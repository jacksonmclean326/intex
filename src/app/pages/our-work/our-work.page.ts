import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import type { Pillar } from '../../../db/schema/enum';
import {
  readWorkPageContent,
  WORK_OVERVIEW_ROUTE,
  type WorkOverviewContent,
  workOverviewSchema,
} from '../../../shared/work-page-content';
import { ImpactMapComponent } from '../../components/impact-map/impact-map.component';
import { PageEditorBarComponent } from '../../components/page-editor-bar/page-editor-bar.component';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { pillars } from './pillars';
import { createWorkPageEditor, pageImageUrl } from './work-page-editor';

function defaultPillar(pillar: Pillar) {
  const { name, goal, photo } = pillars[pillar];
  return { name, goal, photoKey: '', photoAlt: photo.alt };
}

const DEFAULT_OVERVIEW: WorkOverviewContent = {
  title: 'Our Work',
  intro:
    'Explore projects and businesses in the Solomon Islands and see how they support our three pillars.',
  mapHeading: 'Impact Map',
  pillarsHeading: 'Our Three Pillars',
  pillars: {
    education: defaultPillar('education'),
    basic_human_needs: defaultPillar('basic_human_needs'),
    job_creation: defaultPillar('job_creation'),
  },
};

@Component({
  selector: 'app-our-work',
  imports: [
    FormField,
    ImpactMapComponent,
    MatButton,
    PageEditorBarComponent,
    RouterLink,
  ],
  templateUrl: './our-work.page.html',
  styleUrls: [
    '../../styles/_page-editor.scss',
    './work-page.scss',
    './our-work.page.scss',
  ],
})
export class OurWorkPage {
  private readonly heading =
    viewChild<ElementRef<HTMLHeadingElement>>('heading');
  private readonly background =
    viewChild<ElementRef<HTMLVideoElement>>('background');

  protected readonly pillars = Object.values(pillars);
  protected readonly editor = createWorkPageEditor(() => WORK_OVERVIEW_ROUTE);
  protected readonly draft = signal(DEFAULT_OVERVIEW);
  protected readonly workForm = form(this.draft);
  private readonly savedContent = computed(
    () =>
      readWorkPageContent(this.editor.resource.value(), workOverviewSchema) ??
      DEFAULT_OVERVIEW
  );
  protected readonly content = computed(() =>
    this.editor.showDraft() ? this.draft() : this.savedContent()
  );
  protected readonly pageImageUrl = pageImageUrl;
  protected readonly backgroundPlaying = signal(false);
  protected readonly impact = trpcResource(
    inject(TRPC_CLIENT).ourWork.impactMap.query,
    () => ({}),
    { autoRefresh: true }
  );

  constructor() {
    afterNextRender(() => {
      const heading = this.heading()?.nativeElement;
      heading?.scrollIntoView({ block: 'start' });
      heading?.focus({ preventScroll: true });
    });

    afterRenderEffect(() => {
      const video = this.background()?.nativeElement;
      this.backgroundPlaying.set(false);
      if (
        video &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        this.playBackground(video);
      }
    });
  }

  protected startEditing() {
    this.draft.set(this.savedContent());
    this.editor.start();
  }

  protected save() {
    return this.editor.save({
      route: WORK_OVERVIEW_ROUTE,
      content: this.draft(),
    });
  }

  protected uploadPillarPhoto(pillar: Pillar, event: Event) {
    return this.editor.upload(event, photoKey => {
      this.draft.update(content => ({
        ...content,
        pillars: {
          ...content.pillars,
          [pillar]: { ...content.pillars[pillar], photoKey },
        },
      }));
    });
  }

  protected toggleBackground() {
    const video = this.background()?.nativeElement;
    if (!video) return;
    if (video.paused) this.playBackground(video);
    else video.pause();
  }

  private playBackground(video: HTMLVideoElement) {
    video.muted = true;
    void video.play().catch(() => undefined);
  }
}
