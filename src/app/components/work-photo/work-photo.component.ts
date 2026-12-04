// This component gives project photos one shared display and fallback behavior.
import { Component, effect, input, resource, signal } from '@angular/core';
import type { WorkPhoto } from '../../../utils/our-work.types';
import { fetchResult } from '../../services/fetchResult/fetchResult';

@Component({
  selector: 'app-work-photo',
  template: `
    @if (url(); as src) {
      <img [src]="src" [alt]="photo().altText" />
    }
  `,
  styles: `
    :host {
      display: block;
    }

    img {
      inline-size: 100%;
      aspect-ratio: 3 / 2;
      object-fit: contain;
      border-radius: 0.625rem;
    }
  `,
})
export class WorkPhotoComponent {
  readonly photo = input.required<WorkPhoto>();
  protected readonly url = signal<string | undefined>(undefined);
  private readonly image = resource({
    params: () => this.photo().fileKey,
    loader: async ({ params, abortSignal }) => {
      const result = await fetchResult(`/work-photos/${params}`, {
        signal: abortSignal,
      });
      return result.ok ? result.value.blob().catch(() => undefined) : undefined;
    },
  });

  constructor() {
    effect(onCleanup => {
      const image = this.image.value();
      if (!image) {
        this.url.set(undefined);
        return;
      }

      const url = URL.createObjectURL(image);
      this.url.set(url);
      onCleanup(() => {
        URL.revokeObjectURL(url);
      });
    });
  }
}
