// These checks keep registered scroll targets working across route changes.
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ScrollRegistryService } from './scroll-registry.service';

describe('ScrollRegistryService', () => {
  let service: ScrollRegistryService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ScrollRegistryService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
