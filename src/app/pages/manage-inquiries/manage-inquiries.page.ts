import { Component } from '@angular/core';

@Component({
  selector: 'app-manage-inquiries',
  imports: [],
  templateUrl: './manage-inquiries.page.html',
  styleUrl: './manage-inquiries.page.scss',
})
export class ManageInquiriesPage {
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
