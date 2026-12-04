// The shared footer keeps contact details and organization information in sync.
import { Component, ViewEncapsulation } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'custom-footer',
  imports: [RouterLink],
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.scss',
  encapsulation: ViewEncapsulation.ShadowDom,
})
export class FooterComponent {
  currentYear: number = new Date().getFullYear(); // Automatically updates the year
}
