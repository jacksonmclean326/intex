// The accountability page loads and displays the organization’s annual reports.
import { DOCUMENT } from '@angular/common';
import { afterNextRender, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-accountability',
  imports: [RouterLink],
  templateUrl: './accountability.page.html',
  styleUrl: './accountability.page.scss',
})
export class AccountabilityPage {
  private readonly document = inject(DOCUMENT);

  constructor() {
    afterNextRender(() => {
      this.document
        .getElementById('maincontent')
        ?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    });
  }
}
