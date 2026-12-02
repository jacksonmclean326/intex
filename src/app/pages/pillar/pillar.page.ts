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
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { WorkPhotoComponent } from '../../components/work-photo/work-photo.component';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { pillars } from '../our-work/pillars';

@Component({
  selector: 'app-pillar',
  imports: [DatePipe, DecimalPipe, MatButton, RouterLink, WorkPhotoComponent],
  templateUrl: './pillar.page.html',
  styleUrls: ['../our-work/work-page.scss', './pillar.page.scss'],
})
export class PillarPage {
  readonly pillarSlug = input<string>();
  private readonly injector = inject(Injector);
  private readonly heading =
    viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  protected readonly pillar = computed(() =>
    Object.values(pillars).find(item => item.slug === this.pillarSlug())
  );
  protected readonly work = trpcResource(
    inject(TRPC_CLIENT).ourWork.pillar.query,
    () => this.pillar()?.pillar,
    { autoRefresh: true }
  );

  constructor() {
    effect(() => {
      if (!this.pillarSlug()) return;
      afterNextRender(
        () => {
          const heading = this.heading().nativeElement;
          heading.scrollIntoView({ block: 'start' });
          heading.focus({ preventScroll: true });
        },
        { injector: this.injector }
      );
    });
  }
}
