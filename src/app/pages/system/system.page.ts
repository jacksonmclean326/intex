// fhss-synced-file

import { Component, inject, ViewEncapsulation } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MatAnchor } from '@angular/material/button';

type Config = {
  title: string;
  message: string;
  image: string;
};

const DEFAULT_CONFIG: Config = {
  title: '404 - Page not found',
  message: "The page you are looking for doesn't exist or it may have moved.",
  image: 'confused-duck.png',
};

const mp: Record<string, Config> = {
  'forbidden': {
    title: '403 - Forbidden',
    message: "You don't have permission to access this page.",
    image: 'police-duck.jpg',
  },
  'auth-error': {
    title: 'Login Failed',
    message: 'Something went wrong while trying to log you in.',
    image: 'sad-duck.jpg',
  },
  'server-error': {
    title: '500 - Internal Server Error',
    message: 'We ran into an unexpected error!',
    image: 'error-duck.png',
  },
  'not-found': DEFAULT_CONFIG,
};

@Component({
  selector: 'app-system',
  imports: [MatAnchor],
  templateUrl: './system.page.html',
  styleUrl: './system.page.scss',
  encapsulation: ViewEncapsulation.ShadowDom,
})
export class SystemPage {
  private url = inject(ActivatedRoute).snapshot.url.at(0);
  private path = this.url ? this.url.path : 'not-found';
  protected config = mp[this.path] ?? DEFAULT_CONFIG;
}
