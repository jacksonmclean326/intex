import { Component } from '@angular/core';

@Component({
  selector: 'app-get-involved',
  imports: [],
  templateUrl: './get-involved.page.html',
  styleUrl: './get-involved.page.scss',
})
export class GetInvolvedPage {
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
