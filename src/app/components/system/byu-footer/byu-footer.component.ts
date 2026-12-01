// fhss-synced-file

import { Component, ViewEncapsulation } from '@angular/core';

@Component({
  selector: 'byu-footer',
  imports: [],
  templateUrl: './byu-footer.component.html',
  styleUrl: './byu-footer.component.scss',
  encapsulation: ViewEncapsulation.ShadowDom,
})
export class ByuFooterComponent {
  currentYear: number = new Date().getFullYear(); // Automatically updates the year
}
