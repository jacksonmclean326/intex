// fhss-synced-file

import {
  Directive,
  ElementRef,
  inject,
  input,
  OnInit,
  OnDestroy,
} from '@angular/core';
import { ScrollRegistryService } from '../services/scroll-registry/scroll-registry.service';

@Directive({
  selector: '[scrollAnchor]',
})
export class ScrollAnchorDirective implements OnInit, OnDestroy {
  private element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly registery = inject(ScrollRegistryService);
  scrollAnchor = input.required<string>();

  ngOnInit() {
    this.registery.register(this.scrollAnchor(), this.element.nativeElement);
  }

  ngOnDestroy() {
    this.registery.unregister(this.scrollAnchor());
  }
}
