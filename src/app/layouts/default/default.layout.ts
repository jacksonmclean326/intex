import { RouterOutlet } from '@angular/router';
import { afterNextRender, Component, inject, PLATFORM_ID } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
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
  private readonly document = inject(DOCUMENT);
  private readonly fieldUrl = isPlatformBrowser(inject(PLATFORM_ID))
    ? new URL('/field', this.document.baseURI).href
    : '/field';

  constructor() {
    afterNextRender(() => {
      this.document.documentElement.classList.remove('field-app');
      this.loadPublicResources();
    });
  }

  private loadPublicResources(): void {
    const links = [
      {
        id: 'public-font-preconnect',
        rel: 'preconnect',
        href: 'https://fonts.googleapis.com',
      },
      {
        id: 'public-font-file-preconnect',
        rel: 'preconnect',
        href: 'https://fonts.gstatic.com',
      },
      {
        id: 'public-font-ibm',
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,100..700;1,100..700&display=swap',
      },
      {
        id: 'public-font-roboto',
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500&display=swap',
      },
      {
        id: 'public-font-icons',
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200',
      },
    ];
    for (const resource of links) {
      if (this.document.getElementById(resource.id)) continue;
      const link = this.document.createElement('link');
      link.id = resource.id;
      link.rel = resource.rel;
      link.href = resource.href;
      if (resource.id === 'public-font-file-preconnect')
        link.crossOrigin = 'anonymous';
      this.document.head.append(link);
    }
    if (!this.document.getElementById('public-cookie-consent')) {
      const script = this.document.createElement('script');
      script.id = 'public-cookie-consent';
      script.async = true;
      script.src = 'https://consent.trustarc.com/v2/notice/3p3tmg?pcookie';
      this.document.head.append(script);
    }
  }

  readonly headerConfig: HeaderConfig = {
    title: 'Solomon Rise and Care Association',
    menu: [
      { text: 'Home', path: '/' },
      { text: 'About', path: '/about' },
      { text: 'Get Involved', path: '/get-involved' },
      { text: 'Our Work', path: '/our-work' },
      {
        text: 'Field reports',
        path: this.fieldUrl,
        requiredPermissions: ['make_field_changes'],
      },
      // {
      //   text: 'Admin',
      //   path: '/admin',
      //   requiredPermissions: ['manage_inquiries', 'approve_field_changes'],
      // },
    ],
    donate: {
      text: 'Donate',
      path: '/get-involved',
      queryParams: { option: 'donate' },
    },
  };
}
