import { Component, ViewEncapsulation } from '@angular/core';

@Component({
  selector: 'custom-footer',
  imports: [],
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.scss',
  encapsulation: ViewEncapsulation.ShadowDom,
})
export class FooterComponent {
  currentYear: number = new Date().getFullYear(); // Automatically updates the year
}
