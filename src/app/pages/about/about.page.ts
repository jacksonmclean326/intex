import { Component } from '@angular/core';

@Component({
  selector: 'app-about',
  imports: [],
  templateUrl: './about.page.html',
  styleUrl: './about.page.scss',
})
export class AboutPage {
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
