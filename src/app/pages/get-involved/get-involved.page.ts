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
import type { InquiryType } from '../../../db/schema/enum';
import { InquiryFormComponent } from '../../components/inquiry/inquiry.component';

type InvolvementOption = {
  type: InquiryType;
  label: string;
  description: string;
  image: string;
  imagePositionY?: string;
};

const slideshowInterval = 6_000;
const openingPhoto = {
  image: '/system/thumbnail.jpg',
  imagePositionY: '12%',
};

@Component({
  selector: 'app-get-involved',
  imports: [MatButton, InquiryFormComponent],
  templateUrl: './get-involved.page.html',
  styleUrl: './get-involved.page.scss',
})
export class GetInvolvedPage {
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly optionDetails =
    viewChild<ElementRef<HTMLElement>>('optionDetails');
  private readonly inquiry = viewChild.required(InquiryFormComponent);
  private readonly inquiryPanel =
    viewChild.required<ElementRef<HTMLDivElement>>('inquiryPanel');

  private readonly previewOption = signal<InvolvementOption | undefined>(
    undefined
  );
  protected readonly inquiryOpen = signal(false);
  protected readonly slideshowPaused = signal(false);
  protected readonly options: InvolvementOption[] = [
    {
      type: 'volunter_or_mentor',
      label: 'Volunteer',
      description:
        'Give your time and skills to support community projects and make a direct impact in the Solomon Islands.',
      image: '/system/volunteer.png',
    },
    {
      type: 'business',
      label: 'Partner Organization',
      description:
        'Bring your business or organization together with our team to support community-led projects.',
      image: '/system/Partner.jpeg',
    },
    {
      type: 'university',
      label: 'University Group',
      description:
        'University students can put their learning into practice through projects that make a difference in local communities.',
      image: '/system/University.jpg',
      imagePositionY: '34%',
    },
    {
      type: 'donor',
      label: 'Donate',
      description:
        'Make a difference with a donation that helps bring community projects to life.',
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

  protected readonly displayedPhoto = computed(
    () => this.selectedOption() ?? openingPhoto
  );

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
    image.src = next.image;
    return from(image.decode()).pipe(
      map(() => next),
      catchError(() => EMPTY)
    );
  }
}
