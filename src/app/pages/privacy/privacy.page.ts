// The privacy page explains how information from the site is used.
import { DOCUMENT } from '@angular/common';
import { afterNextRender, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-privacy',
  imports: [RouterLink],
  templateUrl: './privacy.page.html',
  styleUrl: './privacy.page.scss',
})
export class PrivacyPage {
  private readonly document = inject(DOCUMENT);

  constructor() {
    afterNextRender(() => {
      this.document
        .getElementById('maincontent')
        ?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    });
  }
}
