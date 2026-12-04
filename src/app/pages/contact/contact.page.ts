// Contact details and the public inquiry form are handled on this page.
import {
  afterNextRender,
  Component,
  ElementRef,
  viewChild,
} from '@angular/core';
import { InquiryFormComponent } from '../../components/inquiry/inquiry.component';

@Component({
  selector: 'app-contact',
  imports: [InquiryFormComponent],
  templateUrl: './contact.page.html',
  styleUrl: './contact.page.scss',
})
export class ContactPage {
  private readonly heading =
    viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  constructor() {
    afterNextRender(() => {
      const heading = this.heading().nativeElement;
      heading.scrollIntoView({ block: 'start' });
      heading.focus({ preventScroll: true });
    });
  }
}
