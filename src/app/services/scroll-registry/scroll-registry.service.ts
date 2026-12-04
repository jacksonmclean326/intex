// Tracks scroll targets so pages can move focus to the right section.
import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class ScrollRegistryService {
  private anchors = new Map<string, HTMLElement>();
  private pending = new Map<string, (() => void)[]>();

  register(key: string, el: HTMLElement) {
    this.anchors.set(key, el);
    const queue = this.pending.get(key);
    if (queue) {
      queue.forEach(fn => {
        fn();
      });
      this.pending.delete(key);
    }
  }

  unregister(key: string) {
    this.anchors.delete(key);
  }

  scrollTo(
    key: string,
    opts: ScrollIntoViewOptions & { delay?: number } = {
      behavior: 'smooth',
      block: 'center',
      delay: 0,
    }
  ) {
    setTimeout(() => {
      const el = this.anchors.get(key);
      if (el) el.scrollIntoView(opts);
      else {
        const q = this.pending.get(key) ?? [];
        q.push(() => this.anchors.get(key)?.scrollIntoView(opts));
        this.pending.set(key, q);
      }
    }, opts.delay ?? 0);
  }
}
