import {
  afterNextRender,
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

const EMPTY_OVERVIEW: WorkOverviewContent = {
  title: '',
  intro: '',
  introVideoKey: '',
  mapHeading: '',
  pillarsHeading: '',
  pillars: {
    education: { name: '', goal: '', photoKey: '', photoAlt: '' },
    basic_human_needs: { name: '', goal: '', photoKey: '', photoAlt: '' },
    job_creation: { name: '', goal: '', photoKey: '', photoAlt: '' },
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

  protected readonly pillars = Object.values(pillars);
  protected readonly editor = createWorkPageEditor(() => WORK_OVERVIEW_ROUTE);
  protected readonly draft = signal(EMPTY_OVERVIEW);
  protected readonly workForm = form(this.draft);
  private readonly savedContent = computed(() =>
    readWorkPageContent(this.editor.resource.value(), workOverviewSchema)
  );
  protected readonly content = computed(() =>
    this.editor.showDraft() ? this.draft() : this.savedContent()
  );
  protected readonly pageImageUrl = pageImageUrl;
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
  }

  protected startEditing() {
    const content = this.savedContent();
    if (!content) return;
    this.draft.set(content);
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

  protected uploadIntroVideo(event: Event) {
    return this.editor.uploadVideo(event, videoKey => {
      this.draft.update(content => ({ ...content, introVideoKey: videoKey }));
    });
  }

  protected removePillarPhoto(pillar: Pillar) {
    this.draft.update(content => ({
      ...content,
      pillars: {
        ...content.pillars,
        [pillar]: { ...content.pillars[pillar], photoKey: '', photoAlt: '' },
      },
    }));
  }
}
