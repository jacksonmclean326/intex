import { Component } from '@angular/core';

@Component({
  selector: 'app-our-work',
  imports: [],
  templateUrl: './our-work.page.html',
  styleUrl: './our-work.page.scss',
})
export class OurWorkPage {
  protected readonly links = [
    {
      title: 'Explore the Docs',
      link: 'https://github.com/FHSS-Web-Team/Documentation',
    },
    {
      title: 'Learn with Tutorials',
      link: 'https://github.com/FHSS-Web-Team/Documentation/blob/main/training/README.md',
    },
  ];
}
