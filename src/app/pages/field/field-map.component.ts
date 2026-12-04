// The field map helps staff find projects while recording work in the islands.
import {
  afterNextRender,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import type { CircleMarker, LatLngBounds, Map as LeafletMap } from 'leaflet';
import { solomonIslands } from '../../components/impact-map/solomon-islands';

export type FieldPoint = { latitude: number; longitude: number };

type FieldMapView = {
  map: LeafletMap;
  marker: CircleMarker;
  bounds: LatLngBounds;
};

@Component({
  selector: 'app-field-map',
  imports: [MatButton],
  template: `
    <p>Tap the map to place a pin, or pan and use the map center.</p>
    <div
      #viewport
      class="viewport"
      role="region"
      aria-label="Map of the Solomon Islands"></div>
    @if (unavailable()) {
      <p role="status">
        The map is unavailable. Use your current location instead.
      </p>
    } @else if (view()) {
      <button matButton type="button" (click)="useCenter()">
        Use map center
      </button>
    }
  `,
  styles: `
    .viewport {
      block-size: clamp(15rem, 45dvh, 24rem);
      z-index: 0;
      background: #dbeef5;
    }

    p {
      margin-block: 0.5rem;
    }
  `,
})
export class FieldMapComponent {
  readonly projectCenter = input<FieldPoint>();
  readonly point = model<FieldPoint>();
  private readonly viewport =
    viewChild.required<ElementRef<HTMLDivElement>>('viewport');
  private readonly destroyRef = inject(DestroyRef);
  protected readonly view = signal<FieldMapView | undefined>(undefined);
  protected readonly unavailable = signal(false);

  constructor() {
    afterNextRender(() => {
      void this.initialize().catch(() => {
        this.unavailable.set(true);
      });
    });
    effect(() => {
      const view = this.view();
      if (!view) return;
      const center = this.projectCenter();
      if (center) {
        view.map.setView([center.latitude, center.longitude], 10);
      } else {
        view.map.fitBounds(view.bounds);
      }
    });
    effect(() => {
      const view = this.view();
      if (!view) return;
      const point = this.point();
      if (!point) {
        view.marker.remove();
        return;
      }
      view.marker.setLatLng([point.latitude, point.longitude]).addTo(view.map);
      if (!view.map.getBounds().contains(view.marker.getLatLng())) {
        view.map.panTo(view.marker.getLatLng());
      }
    });
    this.destroyRef.onDestroy(() => this.view()?.map.remove());
  }

  protected useCenter(): void {
    const map = this.view()?.map;
    const center = map ? map.wrapLatLng(map.getCenter()) : undefined;
    if (center) this.point.set({ latitude: center.lat, longitude: center.lng });
  }

  private async initialize(): Promise<void> {
    const leaflet = await import('leaflet/dist/leaflet-src.esm.js');
    if (this.destroyRef.destroyed) return;

    const map = leaflet.map(this.viewport().nativeElement, {
      preferCanvas: true,
      scrollWheelZoom: false,
      maxZoom: 16,
    });
    const coastline = leaflet
      .polygon(solomonIslands, {
        color: '#4d806a',
        fillColor: '#8ebca0',
        fillOpacity: 1,
        weight: 1,
        interactive: false,
      })
      .addTo(map);
    map.attributionControl.setPrefix(false);
    map.attributionControl.addAttribution(
      '<a href="https://www.naturalearthdata.com/">Natural Earth</a>'
    );
    map.on('click', ({ latlng }) => {
      const point = map.wrapLatLng(latlng);
      this.point.set({ latitude: point.lat, longitude: point.lng });
    });
    const marker = leaflet.circleMarker([0, 0], {
      color: '#fff',
      fillColor: '#0051ba',
      fillOpacity: 1,
      interactive: false,
      radius: 8,
      weight: 2,
    });
    const bounds = coastline.getBounds();
    map.fitBounds(bounds);
    this.view.set({ map, marker, bounds });
  }
}
