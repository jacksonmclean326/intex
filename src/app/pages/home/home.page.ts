import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home-reference.page.html',
  styleUrl: './home-reference.page.scss',
})
export class HomePage {
  protected readonly impactStats = [
    {
      value: '100',
      label: 'Projects Completed',
      icon: 'projects',
    },
    {
      value: '1,000',
      label: 'Jobs Created',
      icon: 'jobs',
    },
    {
      value: '$1,000,000',
      label: 'Donated',
      icon: 'donations',
    },
  ];
}
