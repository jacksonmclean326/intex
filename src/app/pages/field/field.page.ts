import { Component } from '@angular/core';

@Component({
  selector: 'app-field',
  imports: [],
  templateUrl: './field.page.html',
  styleUrl: './field.page.scss',
})
export class FieldPage {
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
