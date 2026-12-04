// Reveals sections as they enter view while respecting reduced-motion settings.
import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  PLATFORM_ID,
  signal,
} from '@angular/core';

@Directive({
  selector: '[appScrollReveal]',
  standalone: true,
  host: {
    '[class.scroll-reveal]': 'revealEnabled()',
    '[class.scroll-reveal--visible]': 'visible()',
  },
})
export class ScrollRevealDirective implements AfterViewInit {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private observer?: IntersectionObserver;

  protected readonly revealEnabled = signal(false);
  protected readonly visible = signal(false);

  ngAfterViewInit(): void {
    if (
      !isPlatformBrowser(this.platformId) ||
      typeof IntersectionObserver === 'undefined'
    )
      return;

    // Don't hide content from people who have reduced motion turned on.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.visible.set(true);
      return;
    }

    this.revealEnabled.set(true);
    const element = this.element.nativeElement;
    const bounds = element.getBoundingClientRect();
    if (bounds.top < window.innerHeight && bounds.bottom > 0) {
      this.visible.set(true);
      return;
    }

    this.observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          this.visible.set(true);
          this.observer?.unobserve(element);
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' }
    );
    this.observer.observe(element);
    this.destroyRef.onDestroy(() => this.observer?.disconnect());
  }
}
