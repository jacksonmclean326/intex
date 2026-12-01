// fhss-synced-file

import { Component, computed, input } from '@angular/core';
import { RouterLink, RouterLinkActive, UrlTree } from '@angular/router';

export type HeaderLink = {
  /** text content of link */
  text: string;

  /**
   * If the path is a string that starts with `http`, it will be used as an absolute path for the href
   *
   * Else it will be used as a relative path for the routerLink
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  path: string | readonly any[] | UrlTree | null | undefined;

  /** if the link should open in a new tab */
  newTab?: boolean;
};

@Component({
  selector: 'byu-header-link',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: 'byu-header-link.html',
  styleUrl: 'byu-header-link.scss',
})
export class NormalizedHeaderItem {
  headerItem = input.required<HeaderLink | string>();

  normalizeHeaderItem = computed(() => {
    const item = this.headerItem();
    if (typeof item === 'string') {
      return {
        text: item,
        routerLink: null,
        href: null,
        newTab: null,
      };
    } else {
      const httpPath =
        typeof item.path === 'string' && item.path.startsWith('http')
          ? item.path
          : null;
      return {
        text: item.text,
        routerLink: httpPath === null ? item.path : null,
        href: httpPath,
        newTab: item.newTab ?? false,
      };
    }
  });
}
