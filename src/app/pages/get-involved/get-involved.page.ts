import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { ActivatedRoute } from '@angular/router';
import {
  catchError,
  EMPTY,
  from,
  fromEvent,
  map,
  merge,
  repeat,
  startWith,
  switchMap,
  timer,
} from 'rxjs';
import { FormField, form } from '@angular/forms/signals';
import {
  DEFAULT_GET_INVOLVED_PAGE_CONTENT,
  GET_INVOLVED_PAGE_CONTENT_ORDER,
  GET_INVOLVED_PAGE_ROUTE,
  getInvolvedPageContentSchema,
  parseGetInvolvedPageContent,
  type GetInvolvedPageContent,
} from '../../../shared/get-involved-page';
import { fetchResult } from '../../services/fetchResult/fetchResult';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { AuthService } from '../../services/auth/auth.service';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { InquiryFormComponent } from '../../components/inquiry/inquiry.component';

type InvolvementOption = {
  type: keyof GetInvolvedPageContent['options'];
  image: string;
  imagePositionY?: string;
};

const slideshowInterval = 6_000;
const openingPhoto = {
  image: '/system/thumbnail.jpg',
  imagePositionY: '12%',
};
type PhotoTarget = keyof GetInvolvedPageContent['options'] | 'opening';

@Component({
  selector: 'app-get-involved',
  imports: [FormField, MatButton, InquiryFormComponent],
  templateUrl: './get-involved.page.html',
  styleUrl: './get-involved.page.scss',
})
export class GetInvolvedPage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly optionDetails =
    viewChild<ElementRef<HTMLElement>>('optionDetails');
  private readonly inquiry = viewChild.required(InquiryFormComponent);
  private readonly inquiryPanel =
    viewChild.required<ElementRef<HTMLDivElement>>('inquiryPanel');

  protected readonly pageResource = trpcResource(
    this.trpc.public.getPageInfo.mutate,
    () => ({ route: GET_INVOLVED_PAGE_ROUTE }),
    { autoRefresh: true }
  );
  protected readonly canEdit = computed(() =>
    this.auth.effectivePermissions().has('edit_pages')
  );
  protected readonly editing = signal(false);
  protected readonly preview = signal(false);
  protected readonly saving = signal(false);
  protected readonly uploading = signal(false);
  protected readonly uploadingFileName = signal('');
  protected readonly uploadedPhotoNames = signal<Record<string, string>>({});
  protected readonly error = signal('');
  protected readonly draft = signal<GetInvolvedPageContent>(
    DEFAULT_GET_INVOLVED_PAGE_CONTENT
  );
  protected readonly involvementForm = form(this.draft);
  protected readonly content = computed(() => {
    if (this.editing() && this.preview() && this.canEdit()) return this.draft();
    const row = this.pageResource
      .value()
      ?.find(page => page.order === GET_INVOLVED_PAGE_CONTENT_ORDER);
    return row
      ? (parseGetInvolvedPageContent(row.text) ??
          DEFAULT_GET_INVOLVED_PAGE_CONTENT)
      : DEFAULT_GET_INVOLVED_PAGE_CONTENT;
  });

  private readonly previewOption = signal<InvolvementOption | undefined>(
    undefined
  );
  protected readonly inquiryOpen = signal(false);
  protected readonly slideshowPaused = signal(false);
  protected readonly options: InvolvementOption[] = [
    {
      type: 'volunter_or_mentor',
      image: '/system/volunteer.png',
    },
    {
      type: 'business',
      image: '/system/Partner.jpeg',
    },
    {
      type: 'university',
      image: '/system/University.jpg',
      imagePositionY: '34%',
    },
    {
      type: 'donor',
      image: '/system/donate.jpeg',
      imagePositionY: '26%',
    },
  ];

  protected readonly selectedOption = computed(() => {
    if (!this.inquiryOpen()) return this.previewOption();

    const type = this.inquiry().selectedType();
    const optionType = type === 'funder' ? 'donor' : type;
    return this.options.find(option => option.type === optionType);
  });

  protected readonly displayedPhoto = computed(() => {
    const option = this.selectedOption();
    if (!option) {
      const photoKey = this.content().openingPhotoKey;
      return {
        ...openingPhoto,
        image: photoKey ? this.imageUrl(photoKey) : openingPhoto.image,
      };
    }
    const photoKey = this.content().options[option.type].photoKey;
    return {
      ...option,
      image: photoKey ? this.imageUrl(photoKey) : option.image,
    };
  });

  protected optionContent(option: InvolvementOption) {
    return this.content().options[option.type];
  }

  protected startEditing() {
    this.draft.set(this.content());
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
    const validated = getInvolvedPageContentSchema.safeParse(this.draft());
    if (!validated.success) {
      this.error.set('Check the required fields and their length limits.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    const result = await trpcResult(
      this.trpc.admin.saveGetInvolvedPage.mutate,
      {
        content: validated.data,
      }
    );
    if (result.ok) {
      await this.pageResource.refresh();
      this.cancelEditing();
    } else {
      this.error.set('Could not save changes. Please try again.');
    }
    this.saving.set(false);
  }

  protected async uploadOptionPhoto(type: PhotoTarget, event: Event) {
    if (
      !this.canEdit() ||
      !this.editing() ||
      this.saving() ||
      this.uploading() ||
      !(event.target instanceof HTMLInputElement)
    )
      return;
    const file = event.target.files?.item(0);
    event.target.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5_000_000
    ) {
      this.error.set('Choose a JPG, PNG, or WebP image up to 5 MB.');
      return;
    }
    this.uploading.set(true);
    this.uploadingFileName.set(file.name);
    this.error.set('');
    try {
      const token = await this.auth.accessToken();
      if (!token) {
        this.error.set('Sign in again to upload an image.');
        return;
      }
      const body = new FormData();
      body.append('file', file);
      const result = await fetchResult('/api/files', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      if (!result.ok) throw new Error('Upload failed');
      const key = (await result.value.text()).trim().replace(/^"|"$/g, '');
      const parsed =
        type === 'opening'
          ? getInvolvedPageContentSchema.shape.openingPhotoKey.safeParse(key)
          : getInvolvedPageContentSchema.shape.options.shape[
              type
            ].shape.photoKey.safeParse(key);
      if (!parsed.success) throw new Error('Invalid image key');
      if (type === 'opening') {
        this.draft.update(content => ({
          ...content,
          openingPhotoKey: parsed.data,
        }));
      } else {
        this.draft.update(content => ({
          ...content,
          options: {
            ...content.options,
            [type]: { ...content.options[type], photoKey: parsed.data },
          },
        }));
      }
      this.uploadedPhotoNames.update(names => ({ ...names, [key]: file.name }));
    } catch {
      this.error.set('Could not upload the image. Please try again.');
    } finally {
      this.uploading.set(false);
      this.uploadingFileName.set('');
    }
  }

  protected removeOptionPhoto(type: PhotoTarget) {
    if (!this.editing() || this.uploading() || this.saving()) return;
    if (type === 'opening') {
      this.draft.update(content => ({ ...content, openingPhotoKey: '' }));
      return;
    }
    this.draft.update(content => ({
      ...content,
      options: {
        ...content.options,
        [type]: { ...content.options[type], photoKey: '' },
      },
    }));
  }

  protected imageUrl(key: string) {
    return `/api/files/${encodeURIComponent(key)}`;
  }

  protected photoLabel(key: string) {
    return this.uploadedPhotoNames()[key] ?? 'Current photo';
  }

  constructor() {
    afterNextRender(() => {
      if (this.route.snapshot.queryParamMap.get('option') === 'donate') {
        const donateOption = this.options.find(
          option => option.type === 'donor'
        );
        if (donateOption) this.selectOption(donateOption);
      }

      const activityEvents = [
        'click',
        'pointerdown',
        'pointermove',
        'keydown',
        'scroll',
        'focusin',
        'focusout',
        'visibilitychange',
      ];
      const rotation = timer(slideshowInterval).pipe(
        switchMap(() => this.loadNextPhoto()),
        repeat()
      );

      merge(
        ...activityEvents.map(event =>
          fromEvent(this.document, event, { capture: true, passive: true })
        )
      )
        .pipe(
          startWith(undefined),
          switchMap(() => rotation),
          takeUntilDestroyed(this.destroyRef)
        )
        .subscribe(option => {
          if (this.canRotate()) this.showOption(option);
        });
    });
  }

  protected selectOption(option: InvolvementOption) {
    this.inquiryOpen.set(true);
    this.showOption(option);
    afterNextRender(() => this.optionDetails()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  private showOption(option: InvolvementOption) {
    if (this.inquiryOpen()) {
      this.inquiry().selectType(option.type);
    } else {
      this.previewOption.set(option);
    }
  }

  private canRotate() {
    if (this.slideshowPaused() || this.document.hidden) return false;
    if (!this.inquiryOpen()) return true;

    const focused = this.document.activeElement;
    return (
      this.inquiry().canChangeTypeAutomatically() &&
      !this.inquiryPanel().nativeElement.contains(focused) &&
      !focused?.closest('.cdk-overlay-container')
    );
  }

  private loadNextPhoto() {
    if (!this.canRotate()) return EMPTY;

    const current = this.selectedOption();
    const index = this.options.findIndex(option => option === current);
    const next = this.options[(index + 1) % this.options.length];
    if (!next) return EMPTY;

    const image = this.document.createElement('img');
    const photoKey = this.content().options[next.type].photoKey;
    image.src = photoKey ? this.imageUrl(photoKey) : next.image;
    return from(image.decode()).pipe(
      map(() => next),
      catchError(() => EMPTY)
    );
  }
}
