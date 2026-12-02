import { DatePipe, DecimalPipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import {
  EMPTY_PILLAR_DETAILS,
  pillarDetailsSchema,
  pillarPageRoutes,
  readWorkPageContent,
  WORK_OVERVIEW_ROUTE,
  workOverviewSchema,
} from '../../../shared/work-page-content';
import { PageEditorBarComponent } from '../../components/page-editor-bar/page-editor-bar.component';
import { WorkPhotoComponent } from '../../components/work-photo/work-photo.component';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { pillars } from '../our-work/pillars';
import {
  createWorkPageEditor,
  pageImageUrl,
} from '../our-work/work-page-editor';

@Component({
  selector: 'app-pillar',
  imports: [
    DatePipe,
    DecimalPipe,
    FormField,
    MatButton,
    PageEditorBarComponent,
    RouterLink,
    WorkPhotoComponent,
  ],
  templateUrl: './pillar.page.html',
  styleUrls: [
    '../../styles/_page-editor.scss',
    '../our-work/work-page.scss',
    './pillar.page.scss',
  ],
})
export class PillarPage {
  readonly pillarSlug = input<string>();
  private readonly injector = inject(Injector);
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly heading =
    viewChild<ElementRef<HTMLHeadingElement>>('heading');

  protected readonly pillar = computed(() =>
    Object.values(pillars).find(item => item.slug === this.pillarSlug())
  );
  protected readonly work = trpcResource(
    this.trpc.ourWork.pillar.query,
    () => this.pillar()?.pillar,
    { autoRefresh: true }
  );
  private readonly overview = trpcResource(
    this.trpc.public.getPageInfo.mutate,
    () => ({ route: WORK_OVERVIEW_ROUTE }),
    { autoRefresh: true }
  );
  protected readonly pillarContent = computed(() => {
    const pillar = this.pillar();
    const overview = readWorkPageContent(
      this.overview.value(),
      workOverviewSchema
    );
    return pillar && (overview?.pillars[pillar.pillar] ?? pillar);
  });
  private readonly editorRoute = computed(() => {
    const pillar = this.pillar();
    return pillar && pillarPageRoutes[pillar.pillar];
  });
  protected readonly editor = createWorkPageEditor(this.editorRoute);
  protected readonly draft = signal(EMPTY_PILLAR_DETAILS);
  protected readonly detailForm = form(this.draft);
  private readonly savedDetails = computed(
    () =>
      (this.editor.resource.isLoading()
        ? undefined
        : readWorkPageContent(
            this.editor.resource.value(),
            pillarDetailsSchema
          )) ?? EMPTY_PILLAR_DETAILS
  );
  protected readonly details = computed(() =>
    this.editor.showDraft() ? this.draft() : this.savedDetails()
  );
  protected readonly visibleStories = computed(() => {
    const overrides = new Map(
      this.details().storyEdits.map(story => [story.id, story.text])
    );
    return (this.work.value()?.stories ?? []).map(story => ({
      ...story,
      text: overrides.get(story.id) ?? story.text,
    }));
  });
  protected readonly pageImageUrl = pageImageUrl;

  constructor() {
    effect(() => {
      if (!this.pillarSlug()) return;
      this.editor.cancel();
      afterNextRender(
        () => {
          const heading = this.heading()?.nativeElement;
          heading?.scrollIntoView({ block: 'start' });
          heading?.focus({ preventScroll: true });
        },
        { injector: this.injector }
      );
    });
  }

  protected startEditing() {
    const saved = this.savedDetails();
    this.draft.set({
      ...saved,
      storyEdits: this.visibleStories().map(({ id, text }) => ({ id, text })),
    });
    this.editor.start();
  }

  protected save() {
    const route = this.editorRoute();
    if (!route) return;
    const draft = this.draft();
    const originals = new Map(
      this.work.value()?.stories.map(story => [story.id, story.text])
    );
    return this.editor.save({
      route,
      content: {
        ...draft,
        storyEdits: draft.storyEdits.filter(
          story => originals.get(story.id) !== story.text.trim()
        ),
      },
    });
  }

  protected galleryIndex(projectId: string) {
    return this.draft().galleries.findIndex(
      gallery => gallery.projectId === projectId
    );
  }

  protected displayGallery(projectId: string) {
    return this.details().galleries.find(
      gallery => gallery.projectId === projectId
    );
  }

  protected uploadProjectPhoto(
    projectId: string,
    altText: string,
    event: Event
  ) {
    return this.editor.upload(event, fileKey => {
      this.draft.update(content => {
        const photo = { fileKey, altText };
        const existing = content.galleries.find(
          gallery => gallery.projectId === projectId
        );
        const galleries = existing
          ? content.galleries.map(gallery =>
              gallery === existing
                ? { ...gallery, photos: [...gallery.photos, photo] }
                : gallery
            )
          : [...content.galleries, { projectId, photos: [photo] }];
        return { ...content, galleries };
      });
    });
  }

  protected removeProjectPhoto(projectId: string, fileKey: string) {
    this.draft.update(content => ({
      ...content,
      galleries: content.galleries.map(gallery =>
        gallery.projectId === projectId
          ? {
              ...gallery,
              photos: gallery.photos.filter(photo => photo.fileKey !== fileKey),
            }
          : gallery
      ),
    }));
  }

  protected restoreProjectPhotos(projectId: string) {
    this.draft.update(content => ({
      ...content,
      galleries: content.galleries.filter(
        gallery => gallery.projectId !== projectId
      ),
    }));
  }

  protected storyTitle(id: string) {
    return this.work.value()?.stories.find(story => story.id === id)
      ?.projectName;
  }

  protected addStory() {
    this.draft.update(content => ({
      ...content,
      stories: [
        ...content.stories,
        { id: crypto.randomUUID(), title: '', text: '' },
      ],
    }));
  }

  protected removeStory(id: string) {
    this.draft.update(content => ({
      ...content,
      stories: content.stories.filter(story => story.id !== id),
    }));
  }
}
