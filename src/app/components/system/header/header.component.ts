// The site header handles navigation, account actions, and the mobile menu.
import {
  Component,
  computed,
  input,
  inject,
  signal,
  HostListener,
  ViewEncapsulation,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { UrlTree, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth/auth.service';
import { HeaderLink, NormalizedHeaderItem } from './header-link/header-link';
import { Permission } from '../../../../db/schema/user';

type MenuLink = {
  /** text content of the link */
  text: string;

  /**
   * If the link is a string that starts with `http`, it will be used as an absolute path for the href
   *
   * Else it will be used as a relative path for the routerLink
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  path: string | readonly any[] | UrlTree | null | undefined;

  /** if the link should open in a new tab */
  newTab?: boolean;

  /** list of permissions that a user must have at least one of to see the link */
  requiredPermissions?: Permission[];

  /** if instead the user should have all of the required permissions */
  haveAll?: boolean;

  /** if the user must be authenticated to see the link */
  needsAuthentication?: boolean;
};

type MenuDropdown = {
  /** text content of the link */
  text: string;

  /** items to display in the dropdown menu */
  items: MenuLink[];
};

type HeaderMenu = MenuLink | MenuDropdown;

export type HeaderConfig = {
  /** Optional heading shown beside the site logo */
  title?: HeaderLink | string;

  /** Optional subtitle: a link or plain text */
  subtitle?: HeaderLink | string;

  /** Optional breadcrumbs for navigational context: links or plain texts */
  breadcrumbs?: (HeaderLink | string)[];

  /** Whether the sign in button is shown in the header. Defaults to true */
  signin?: boolean;

  /** Optional donate link displayed beside the sign in button */
  donate?: HeaderLink;

  /** Optional menu items: links or dropdowns, potentially restricted by authentication or permissions */
  menu?: HeaderMenu[];
};

@Component({
  selector: 'custom-header',
  imports: [NormalizedHeaderItem, NgTemplateOutlet, RouterLink],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
  encapsulation: ViewEncapsulation.ShadowDom,
})
export class HeaderComponent {
  auth = inject(AuthService);
  config = input.required<HeaderConfig>();
  router = inject(Router);
  protected readonly isAdmin = computed(() => {
    const permissions = this.auth.effectivePermissions();
    return (
      this.auth.roles().has('admin') ||
      (permissions.has('manage_inquiries') &&
        permissions.has('approve_field_changes')) ||
      permissions.has('manage_users')
    );
  });

  openDropdown: MenuDropdown | null = null;
  isMenuOpen = signal(false);

  isMenuLink(item: HeaderMenu): item is MenuLink {
    return 'path' in item;
  }

  isMenuLinkVisible(link: MenuLink) {
    return link.requiredPermissions !== undefined
      ? link.requiredPermissions[link.haveAll ? 'every' : 'some'](permission =>
          this.auth.effectivePermissions().has(permission)
        )
      : this.auth.authenticated() || !link.needsAuthentication;
  }

  isMenuLinkActive(
    path: string | readonly unknown[] | UrlTree | null | undefined
  ) {
    if (!path) return false;
    let url: string;
    if (path instanceof UrlTree) {
      url = this.router.serializeUrl(path);
    } else if (typeof path === 'string') {
      url = path;
    } else {
      return false;
    }
    return this.router.url.includes(url);
  }

  isMenuDropdownVisible(dropdown: MenuDropdown) {
    return dropdown.items.some(item => this.isMenuLinkVisible(item));
  }

  isMenuDropdownActive(dropdown: MenuDropdown) {
    return dropdown.items.some(item => this.isMenuLinkActive(item.path));
  }

  toggleDropdown(dropdown: MenuDropdown) {
    this.openDropdown = this.openDropdown === dropdown ? null : dropdown;
  }

  toggleMenu() {
    this.isMenuOpen.update(prev => !prev);
  }

  skipToMain(event: MouseEvent) {
    event.preventDefault();

    const el = document.getElementById('maincontent');
    if (!el) return;

    el.scrollIntoView({ block: 'start' });
    el.focus({ preventScroll: true });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(ev: MouseEvent) {
    const path = ev.composedPath();
    const target = path[0];

    if (target instanceof Element) {
      if (target.className !== 'nav-item-content') {
        this.openDropdown = null;

        if (target.className !== 'hamburger' && target.className !== 'bar') {
          this.isMenuOpen.set(false);
        }
      }
    }
  }
}
