// The slideshow lets visitors move through a project’s field photos.
import { Component, computed, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import type { WorkPhoto } from '../../../utils/our-work.types';
import { WorkPhotoComponent } from '../work-photo/work-photo.component';

@Component({
  selector: 'app-work-photo-slideshow',
  imports: [MatButton, WorkPhotoComponent],
  template: `
    @if (currentPhoto(); as photo) {
      <div class="slideshow">
        <app-work-photo [photo]="photo" />
        @if (photos().length > 1) {
          <div class="slideshow-controls" aria-label="Photo slideshow controls">
            <button
              matButton
              type="button"
              aria-label="Previous photo"
              (click)="showPrevious()">
              Previous
            </button>
            <span aria-live="polite">
              {{ activeIndex() + 1 }} of {{ photos().length }}
            </span>
            <button
              matButton
              type="button"
              aria-label="Next photo"
              (click)="showNext()">
              Next
            </button>
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .slideshow {
      display: grid;
      gap: 0.5rem;
    }

    .slideshow-controls {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }
  `,
})
export class WorkPhotoSlideshowComponent {
  readonly photos = input.required<WorkPhoto[]>();
  protected readonly activeIndex = signal(0);
  protected readonly currentPhoto = computed(
    () => this.photos()[this.activeIndex()]
  );

  protected showPrevious() {
    const length = this.photos().length;
    if (length < 2) return;
    this.activeIndex.update(index => (index - 1 + length) % length);
  }

  protected showNext() {
    const length = this.photos().length;
    if (length < 2) return;
    this.activeIndex.update(index => (index + 1) % length);
  }
}
