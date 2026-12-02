import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { ImpactMapComponent } from '../../components/impact-map/impact-map.component';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { pillars } from './pillars';

@Component({
  selector: 'app-our-work',
  imports: [ImpactMapComponent, MatButton, RouterLink],
  templateUrl: './our-work.page.html',
  styleUrls: ['./work-page.scss', './our-work.page.scss'],
})
export class OurWorkPage {
  private readonly heading =
    viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  protected readonly pillars = Object.values(pillars);
  protected readonly impact = trpcResource(
    inject(TRPC_CLIENT).ourWork.impactMap.query,
    () => ({}),
    { autoRefresh: true }
  );

  constructor() {
    afterNextRender(() => {
      const heading = this.heading().nativeElement;
      heading.scrollIntoView({ block: 'start' });
      heading.focus({ preventScroll: true });
    });
  }
}
