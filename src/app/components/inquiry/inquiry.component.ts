import { Component, input } from '@angular/core';

@Component({
  selector: 'app-inquiry-form',
  imports: [],
  templateUrl: './inquiry.component.html',
  styleUrl: './inquiry.component.scss',
})
export class InquiryFormComponent {
  protected readonly type = input<string>();
}
