// Normalizes header items so labels and internal or external links render the same way.
import { Component, computed, input } from '@angular/core';
import {
  RouterLink,
  RouterLinkActive,
  type Params,
  type UrlTree,
} from '@angular/router';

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

  /** optional query string values for internal routes */
  queryParams?: Params;

  /** if the link should open in a new tab */
  newTab?: boolean;
};

@Component({
  selector: 'header-link',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: 'header-link.html',
  styleUrl: 'header-link.scss',
})
export class NormalizedHeaderItem {
  headerItem = input.required<HeaderLink | string>();
  showHeart = input(false);

  normalizeHeaderItem = computed(() => {
    const item = this.headerItem();
    if (typeof item === 'string') {
      return {
        text: item,
        routerLink: null,
        href: null,
        newTab: null,
        queryParams: null,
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
        queryParams: item.queryParams ?? null,
      };
    }
  });
}
