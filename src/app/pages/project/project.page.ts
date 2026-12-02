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
import { z } from 'zod';
import { WorkPhotoComponent } from '../../components/work-photo/work-photo.component';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { pillars } from '../our-work/pillars';

const projectIdSchema = z.uuid();

@Component({
  selector: 'app-project',
  imports: [MatButton, RouterLink, WorkPhotoComponent],
  templateUrl: './project.page.html',
  styleUrls: ['../our-work/work-page.scss', './project.page.scss'],
})
export class ProjectPage {
  readonly projectId = input<string>();
  private readonly heading =
    viewChild.required<ElementRef<HTMLHeadingElement>>('heading');
  private readonly injector = inject(Injector);

  protected readonly pillars = pillars;
  protected readonly validId = computed(() => {
    const result = projectIdSchema.safeParse(this.projectId());
    return result.success ? result.data.toLowerCase() : undefined;
  });
  protected readonly work = trpcResource(
    inject(TRPC_CLIENT).ourWork.project.query,
    this.validId,
    { autoRefresh: true }
  );
  protected readonly project = computed(() => {
    const work = this.work.value();
    return work?.id === this.validId() ? work : undefined;
  });

  constructor() {
    effect(() => {
      if (!this.projectId()) return;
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
