// Loads the Our Work content, map points, and business listings for visitors.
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

type PillarPhotoDrag = {
  pillar: Pillar;
  pointerId: number;
  startX: number;
  startY: number;
  startPositionX: number;
  startPositionY: number;
  frameWidth: number;
  frameHeight: number;
};

const EMPTY_OVERVIEW: WorkOverviewContent = {
  title: '',
  intro: '',
  introVideoKey: '',
  mapHeading: '',
  pillarsHeading: '',
  pillars: {
    education: {
      name: '',
      goal: '',
      photoKey: '',
      photoAlt: '',
      photoPositionX: 50,
      photoPositionY: 50,
      photoZoom: 50,
    },
    basic_human_needs: {
      name: '',
      goal: '',
      photoKey: '',
      photoAlt: '',
      photoPositionX: 50,
      photoPositionY: 50,
      photoZoom: 50,
    },
    job_creation: {
      name: '',
      goal: '',
      photoKey: '',
      photoAlt: '',
      photoPositionX: 50,
      photoPositionY: 50,
      photoZoom: 50,
    },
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
  protected readonly draggingPillarPhoto = signal<Pillar | undefined>(
    undefined
  );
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
  private pillarPhotoDrag: PillarPhotoDrag | undefined;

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
          [pillar]: {
            ...content.pillars[pillar],
            photoKey,
            photoPositionX: 50,
            photoPositionY: 50,
            photoZoom: 50,
          },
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
        [pillar]: {
          ...content.pillars[pillar],
          photoKey: '',
          photoAlt: '',
          photoPositionX: 50,
          photoPositionY: 50,
          photoZoom: 50,
        },
      },
    }));
  }

  protected startPillarPhotoDrag(pillar: Pillar, event: PointerEvent) {
    const preview = event.currentTarget;
    if (
      !this.draft().pillars[pillar].photoKey ||
      event.button !== 0 ||
      !(preview instanceof HTMLElement)
    )
      return;
    const image = preview.querySelector('img');
    if (!image?.complete || !image.naturalWidth || !image.naturalHeight) return;

    const bounds = preview.getBoundingClientRect();
    const photo = this.draft().pillars[pillar];
    this.pillarPhotoDrag = {
      pillar,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPositionX: photo.photoPositionX,
      startPositionY: photo.photoPositionY,
      frameWidth: bounds.width,
      frameHeight: bounds.height,
    };
    preview.setPointerCapture(event.pointerId);
    this.draggingPillarPhoto.set(pillar);
  }

  protected movePillarPhoto(event: PointerEvent) {
    const drag = this.pillarPhotoDrag;
    if (drag?.pointerId !== event.pointerId) return;
    this.updatePillarPhotoCrop(drag.pillar, {
      photoPositionX: this.clampPosition(
        drag.startPositionX +
          ((event.clientX - drag.startX) / drag.frameWidth) * 100
      ),
      photoPositionY: this.clampPosition(
        drag.startPositionY +
          ((event.clientY - drag.startY) / drag.frameHeight) * 100
      ),
    });
  }

  protected endPillarPhotoDrag(event: PointerEvent) {
    if (this.pillarPhotoDrag?.pointerId !== event.pointerId) return;
    this.pillarPhotoDrag = undefined;
    this.draggingPillarPhoto.set(undefined);
  }

  protected nudgePillarPhoto(pillar: Pillar, event: KeyboardEvent) {
    const movement = 2;
    const photo = this.draft().pillars[pillar];
    let photoPositionX = photo.photoPositionX;
    let photoPositionY = photo.photoPositionY;
    switch (event.key) {
      case 'ArrowLeft':
        photoPositionX += movement;
        break;
      case 'ArrowRight':
        photoPositionX -= movement;
        break;
      case 'ArrowUp':
        photoPositionY += movement;
        break;
      case 'ArrowDown':
        photoPositionY -= movement;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.updatePillarPhotoCrop(pillar, {
      photoPositionX: this.clampPosition(photoPositionX),
      photoPositionY: this.clampPosition(photoPositionY),
    });
  }

  protected resetPillarPhotoCrop(pillar: Pillar) {
    this.updatePillarPhotoCrop(pillar, {
      photoPositionX: 50,
      photoPositionY: 50,
      photoZoom: 50,
    });
  }

  protected pillarPhotoTransform(
    photo: WorkOverviewContent['pillars'][Pillar]
  ) {
    return `translate(-50%, -50%) scale(${this.photoZoomScale(photo.photoZoom)})`;
  }

  protected pillarPhotoZoomLabel(
    photo: WorkOverviewContent['pillars'][Pillar]
  ) {
    return this.photoZoomScale(photo.photoZoom).toFixed(2);
  }

  private updatePillarPhotoCrop(
    pillar: Pillar,
    crop: Partial<
      Pick<
        WorkOverviewContent['pillars'][Pillar],
        'photoPositionX' | 'photoPositionY' | 'photoZoom'
      >
    >
  ) {
    this.draft.update(content => ({
      ...content,
      pillars: {
        ...content.pillars,
        [pillar]: { ...content.pillars[pillar], ...crop },
      },
    }));
  }

  private clampPosition(value: number) {
    return Math.min(100, Math.max(0, value));
  }

  private photoZoomScale(zoom: number) {
    return zoom <= 50 ? 0.25 + (zoom / 50) * 0.75 : 1 + ((zoom - 50) / 50) * 4;
  }
}
