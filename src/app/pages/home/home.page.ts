// Homepage content, impact totals, and the admin editing flow are managed here.
import { DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { ScrollRevealDirective } from '../../directives/scroll-reveal.directive';
import { TRPC_CLIENT } from '../../utils/trpc.client';

import {
  DEFAULT_HOME_PAGE_CONTENT,
  HOME_PAGE_CONTENT_ORDER,
  HOME_PAGE_ROUTE,
  homePageContentSchema,
  parseHomePageContent,
  type HomePageContent,
} from '../../../shared/home-page';
import { AuthService } from '../../services/auth/auth.service';
import { uploadImage } from '../../services/file/image-upload';
import {
  uploadVideo as uploadVideoFile,
  videoUploadAccept,
} from '../../services/file/video-upload';
import { trpcResult } from '../../services/trpcResult/trpcResult';

type HeroPhotoDrag = {
  pointerId: number;
  startX: number;
  startY: number;
  startPositionX: number;
  startPositionY: number;
  frameWidth: number;
  frameHeight: number;
};

type HomePillar = 'education' | 'basic-human-needs' | 'job-creation';

@Component({
  selector: 'app-home',
  imports: [
    DecimalPipe,
    FormField,
    ScrollRevealDirective,
    MatButton,
    MatIcon,
    RouterLink,
  ],
  templateUrl: './home-reference.page.html',
  styleUrl: './home-reference.page.scss',
})
export class HomePage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly auth = inject(AuthService);
  protected readonly homeContent = trpcResource(
    this.trpc.public.getPageInfo.mutate,
    () => ({ route: HOME_PAGE_ROUTE }),
    { autoRefresh: true }
  );
  private readonly impact = trpcResource(
    this.trpc.public.getHomeImpact.query,
    () => ({}),
    { autoRefresh: true }
  );

  protected readonly impactStats = computed(() => {
    const totals = this.impact.value();
    return [
      { value: totals?.projects, label: 'Projects', icon: 'projects' },
      { value: totals?.jobs, label: 'Jobs Created', icon: 'jobs' },
      {
        value: totals ? totals.donatedCents / 100 : undefined,
        label: 'Donated',
        icon: 'donations',
      },
    ];
  });
  private readonly hoveredPillar = signal<HomePillar | null>(null);
  private readonly focusedPillar = signal<HomePillar | null>(null);
  private readonly selectedPillar = signal<HomePillar | null>(null);
  protected readonly activePillar = computed(
    () => this.hoveredPillar() ?? this.focusedPillar() ?? this.selectedPillar()
  );

  protected readonly canEdit = computed(() => this.auth.roles().has('admin'));
  protected readonly editing = signal(false);
  protected readonly preview = signal(false);
  protected readonly saving = signal(false);
  protected readonly uploading = signal(false);
  protected readonly uploadingFileName = signal('');
  protected readonly uploadedPhotoNames = signal<Record<string, string>>({});
  protected readonly uploadedVideoNames = signal<Record<string, string>>({});
  protected readonly videoUploadAccept = videoUploadAccept;
  protected readonly draggingHeroPhoto = signal(false);
  private readonly heroPhotoCoverScale = signal(1);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly error = signal('');
  protected readonly draft = signal<HomePageContent>({
    ...DEFAULT_HOME_PAGE_CONTENT,
  });
  protected readonly homeForm = form(this.draft);
  private heroPhotoDrag: HeroPhotoDrag | undefined;
  private heroPhotoResizeObserver: ResizeObserver | undefined;
  protected readonly content = computed(() => {
    if (this.editing() && this.preview() && this.canEdit()) return this.draft();
    const row = this.homeContent
      .value()
      ?.find(row => row.order === HOME_PAGE_CONTENT_ORDER);
    return row ? parseHomePageContent(row.text) : undefined;
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.heroPhotoResizeObserver?.disconnect());
  }

  protected hoverPillar(pillar: HomePillar, event: PointerEvent): void {
    if (event.pointerType === 'mouse' || event.pointerType === 'pen')
      this.hoveredPillar.set(pillar);
  }

  protected leavePillar(pillar: HomePillar): void {
    if (this.hoveredPillar() === pillar) this.hoveredPillar.set(null);
  }

  protected focusPillar(pillar: HomePillar): void {
    this.focusedPillar.set(pillar);
  }

  protected blurPillar(pillar: HomePillar, event: FocusEvent): void {
    const card = event.currentTarget;
    if (
      card instanceof HTMLElement &&
      event.relatedTarget instanceof Node &&
      card.contains(event.relatedTarget)
    )
      return;

    if (this.focusedPillar() === pillar) this.focusedPillar.set(null);
  }

  protected togglePillar(pillar: HomePillar, event: MouseEvent): void {
    const closing = this.updatePillarSelection(pillar);
    if (closing && event.currentTarget instanceof HTMLButtonElement)
      event.currentTarget.blur();
  }

  private updatePillarSelection(pillar: HomePillar): boolean {
    const closing = this.selectedPillar() === pillar;
    this.selectedPillar.set(closing ? null : pillar);
    if (closing) {
      if (this.hoveredPillar() === pillar) this.hoveredPillar.set(null);
      if (this.focusedPillar() === pillar) this.focusedPillar.set(null);
    }
    return closing;
  }

  protected startEditing() {
    this.draft.set(this.content() ?? DEFAULT_HOME_PAGE_CONTENT);
    this.error.set('');
    this.preview.set(false);
    this.editing.set(true);
  }

  protected cancelEditing() {
    this.editing.set(false);
    this.preview.set(false);
    this.error.set('');
  }

  protected async save() {
    if (!this.canEdit() || this.saving() || this.uploading()) return;
    const validated = homePageContentSchema.safeParse(this.draft());
    if (!validated.success) {
      this.error.set('Check the required fields and their length limits.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const result = await trpcResult(this.trpc.admin.saveHomePage.mutate, {
      content: validated.data,
    });
    if (result.ok) {
      await this.homeContent.refresh();
      this.cancelEditing();
    } else {
      this.error.set('Could not save homepage changes. Please try again.');
    }
    this.saving.set(false);
  }

  protected async uploadPhoto(event: Event) {
    return this.uploadImage(event, 'photoKey');
  }

  protected async uploadQuoteVideo(event: Event) {
    if (
      !this.canEdit() ||
      this.saving() ||
      this.uploading() ||
      !(event.target instanceof HTMLInputElement)
    )
      return;
    const file = event.target.files?.item(0);
    event.target.value = '';
    if (!file) return;

    this.uploading.set(true);
    this.uploadingFileName.set(file.name);
    this.error.set('');
    try {
      const result = await uploadVideoFile(this.auth, file);
      if (!result.ok) {
        this.error.set(result.error);
        return;
      }
      const key = result.value;
      this.draft.update(content => ({
        ...content,
        photoKey: '',
        videoKey: key,
      }));
      if (!this.draft().photoAlt.trim()) {
        this.draft.update(content => ({
          ...content,
          photoAlt: 'Video accompanying the homepage quote',
        }));
      }
      this.uploadedVideoNames.update(names => ({ ...names, [key]: file.name }));
    } finally {
      this.uploading.set(false);
      this.uploadingFileName.set('');
    }
  }

  protected async uploadHeroPhoto(event: Event) {
    return this.uploadImage(event, 'heroPhotoKey');
  }

  protected removePhoto(target: 'photoKey' | 'heroPhotoKey') {
    this.draft.update(content => ({
      ...content,
      [target]: '',
      [target === 'photoKey' ? 'photoAlt' : 'heroPhotoAlt']: '',
      ...(target === 'photoKey' ? { videoKey: '' } : {}),
      ...(target === 'heroPhotoKey'
        ? { heroPhotoPositionX: 50, heroPhotoPositionY: 50, heroPhotoZoom: 50 }
        : {}),
    }));
  }

  protected removeQuoteVideo() {
    this.draft.update(content => ({
      ...content,
      videoKey: '',
      photoAlt: '',
    }));
  }

  protected resetHeroPhotoCrop() {
    this.draft.update(content => ({
      ...content,
      heroPhotoPositionX: 50,
      heroPhotoPositionY: 50,
      heroPhotoZoom: 50,
    }));
  }

  protected startHeroPhotoDrag(event: PointerEvent) {
    const preview = event.currentTarget;
    if (
      !this.draft().heroPhotoKey ||
      event.button !== 0 ||
      !(preview instanceof HTMLElement)
    )
      return;
    const image = preview.querySelector('img');
    if (!image?.complete || !image.naturalWidth || !image.naturalHeight) return;

    const bounds = preview.getBoundingClientRect();
    this.heroPhotoDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPositionX: this.draft().heroPhotoPositionX,
      startPositionY: this.draft().heroPhotoPositionY,
      frameWidth: bounds.width,
      frameHeight: bounds.height,
    };
    preview.setPointerCapture(event.pointerId);
    this.draggingHeroPhoto.set(true);
  }

  protected moveHeroPhoto(event: PointerEvent) {
    const drag = this.heroPhotoDrag;
    if (drag?.pointerId !== event.pointerId) return;

    const positionX = this.clampPosition(
      drag.startPositionX +
        ((event.clientX - drag.startX) / drag.frameWidth) * 100
    );
    const positionY = this.clampPosition(
      drag.startPositionY +
        ((event.clientY - drag.startY) / drag.frameHeight) * 100
    );
    this.draft.update(content => ({
      ...content,
      heroPhotoPositionX: positionX,
      heroPhotoPositionY: positionY,
    }));
  }

  protected endHeroPhotoDrag(event: PointerEvent) {
    if (this.heroPhotoDrag?.pointerId !== event.pointerId) return;
    this.heroPhotoDrag = undefined;
    this.draggingHeroPhoto.set(false);
  }

  protected nudgeHeroPhoto(event: KeyboardEvent) {
    const movement = 2;
    let positionX = this.draft().heroPhotoPositionX;
    let positionY = this.draft().heroPhotoPositionY;
    switch (event.key) {
      case 'ArrowLeft':
        positionX += movement;
        break;
      case 'ArrowRight':
        positionX -= movement;
        break;
      case 'ArrowUp':
        positionY += movement;
        break;
      case 'ArrowDown':
        positionY -= movement;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.draft.update(content => ({
      ...content,
      heroPhotoPositionX: this.clampPosition(positionX),
      heroPhotoPositionY: this.clampPosition(positionY),
    }));
  }

  private clampPosition(value: number) {
    return Math.min(100, Math.max(0, value));
  }

  protected heroPhotoTransform() {
    const photo =
      this.editing() && !this.preview()
        ? this.draft()
        : (this.content() ?? DEFAULT_HOME_PAGE_CONTENT);
    const zoom = photo.heroPhotoZoom;
    const scale = zoom <= 50 ? 0.25 + (zoom / 50) * 0.75 : 1 + (zoom - 50) / 50;
    return `translate(-50%, -50%) scale(${this.heroPhotoCoverScale() * scale})`;
  }

  protected heroPhotoZoomLabel() {
    const photo =
      this.editing() && !this.preview()
        ? this.draft()
        : (this.content() ?? DEFAULT_HOME_PAGE_CONTENT);
    const zoom = photo.heroPhotoZoom;
    const scale = zoom <= 50 ? 0.25 + (zoom / 50) * 0.75 : 1 + (zoom - 50) / 50;
    return scale.toFixed(2);
  }

  protected updateHeroPhotoScale(event: Event) {
    const image = event.currentTarget;
    if (
      !(image instanceof HTMLImageElement) ||
      !image.naturalWidth ||
      !image.naturalHeight
    )
      return;
    const frame = image.parentElement;
    if (!(frame instanceof HTMLElement)) return;

    const updateScale = () => {
      const bounds = frame.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const frameRatio = bounds.width / bounds.height;
      const imageRatio = image.naturalWidth / image.naturalHeight;
      this.heroPhotoCoverScale.set(
        Math.max(frameRatio / imageRatio, imageRatio / frameRatio)
      );
    };

    this.heroPhotoResizeObserver?.disconnect();
    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      this.heroPhotoResizeObserver = new ResizeObserver(updateScale);
      this.heroPhotoResizeObserver.observe(frame);
    }
  }

  protected photoLabel(target: 'photoKey' | 'heroPhotoKey') {
    const key = this.draft()[target];
    return key ? (this.uploadedPhotoNames()[key] ?? 'Current photo') : '';
  }

  protected videoLabel() {
    const key = this.draft().videoKey;
    return key ? (this.uploadedVideoNames()[key] ?? 'Current video') : '';
  }

  private async uploadImage(event: Event, target: 'photoKey' | 'heroPhotoKey') {
    if (
      !this.canEdit() ||
      this.saving() ||
      this.uploading() ||
      !(event.target instanceof HTMLInputElement)
    )
      return;
    const file = event.target.files?.item(0);
    event.target.value = '';
    if (!file) return;
    this.uploading.set(true);
    this.uploadingFileName.set(file.name);
    this.error.set('');
    try {
      const result = await uploadImage(this.auth, file);
      if (!result.ok) {
        this.error.set(result.error);
        return;
      }
      const key = result.value;
      this.draft.update(content => ({
        ...content,
        [target]: key,
        ...(target === 'photoKey' ? { videoKey: '' } : {}),
      }));
      if (target === 'heroPhotoKey') this.resetHeroPhotoCrop();
      const altTarget = target === 'photoKey' ? 'photoAlt' : 'heroPhotoAlt';
      if (!this.draft()[altTarget].trim()) {
        this.draft.update(content => ({
          ...content,
          [altTarget]:
            target === 'photoKey'
              ? 'Photo accompanying the homepage quote'
              : 'Homepage background photo',
        }));
      }
      this.uploadedPhotoNames.update(names => ({
        ...names,
        [key]: file.name,
      }));
    } finally {
      this.uploading.set(false);
      this.uploadingFileName.set('');
    }
  }
}
