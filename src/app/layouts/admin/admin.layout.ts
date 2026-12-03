import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';

@Component({
  selector: 'app-admin-layout',
  imports: [
    MatIconModule,
    MatListModule,
    MatSidenavModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  templateUrl: './admin.layout.html',
  styleUrl: './admin.layout.scss',
})
export class AdminLayout {
  protected readonly sections = [
    { label: 'Inquiries', path: 'inquiries', icon: 'mail' },
    { label: 'Donations', path: 'donations', icon: 'volunteer_activism' },
    { label: 'Field reports', path: 'field-reports', icon: 'assignment' },
    { label: 'Projects', path: 'projects', icon: 'map' },
    { label: 'Users', path: 'users', icon: 'people' },
  ];
}
