// fhss-synced-file

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ByuHeaderComponent } from './byu-header.component';
import { AuthService } from '../../../services/auth/auth.service';

describe('ByuHeaderComponent', () => {
  let component: ByuHeaderComponent;
  let fixture: ComponentFixture<ByuHeaderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ByuHeaderComponent],
      providers: [
        {
          provide: AuthService,
          useValue: {
            authenticated: () => false,
            preferredName: () => '',
            login: vi.fn(),
            logout: vi.fn(),
            effectivePermissions: () => new Set<string>(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ByuHeaderComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', {
      title: 'Test Title',
      breadcrumbs: [],
      menu: [],
    });
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
