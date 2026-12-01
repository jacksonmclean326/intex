import { RouterOutlet } from '@angular/router';
import { Component } from '@angular/core';
import { FooterComponent } from '../../components/system/footer/footer.component';
import {
  HeaderComponent,
  HeaderConfig,
} from '../../components/system/header/header.component';

@Component({
  selector: 'app-default-layout',
  imports: [RouterOutlet, HeaderComponent, FooterComponent],
  templateUrl: './default.layout.html',
  styleUrl: './default.layout.scss',
})
export class DefaultLayout {
  readonly headerConfig: HeaderConfig = {
    title: 'Solomon Rise & Care Association',
    menu: [
      { text: 'Home', path: '/' },
      { text: 'About Us', path: '/about' },
      { text: 'Get Involved', path: '/get-involved' },
      // {
      //   text: 'Admin',
      //   path: '/admin',
      //   requiredPermissions: ['manage_inquiries', 'approve_field_changes'],
      // },
    ],
  };
}
