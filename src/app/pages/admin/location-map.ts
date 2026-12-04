// Map helpers turn saved locations into the shape used by admin screens.
import {
  afterNextRender,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { CircleMarker, Map as LeafletMap } from 'leaflet';
import { solomonIslands } from '../../components/impact-map/solomon-islands';

type Coordinates = { latitude: number; longitude: number };

@Component({
  selector: 'app-location-map',
  template: `
    <p>Click the map to place or move the pin.</p>
    <div
      #viewport
      class="viewport"
      role="group"
      aria-label="Solomon Islands location map"></div>
    @if (unavailable()) {
      <p role="status">The map could not load. Enter the coordinates below.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: 1rem;
    }
    p {
      margin: 0 0 0.5rem;
    }
    .viewport {
      height: 18rem;
      isolation: isolate;
      background: #dcebf1;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 0.5rem;
    }
  `,
})
export class LocationMap {
  readonly latitude = input.required<number | null>();
  readonly longitude = input.required<number | null>();
  readonly pinPlaced = output<Coordinates>();
  protected readonly unavailable = signal(false);

  private readonly viewport =
    viewChild.required<ElementRef<HTMLDivElement>>('viewport');
  private readonly destroyRef = inject(DestroyRef);
  private readonly view = signal<{ map: LeafletMap; pin: CircleMarker } | null>(
    null
  );

  constructor() {
    afterNextRender(() => {
      void this.initialize().catch(() => {
        this.unavailable.set(true);
      });
    });
    effect(() => {
      const view = this.view();
      if (!view) return;
      const latitude = this.latitude();
      const longitude = this.longitude();
      if (
        latitude === null ||
        longitude === null ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      ) {
        view.pin.remove();
        return;
      }
      view.pin.setLatLng([latitude, longitude]).addTo(view.map);
    });
  }

  private async initialize(): Promise<void> {
    const leaflet = await import('leaflet/dist/leaflet-src.esm.js');
    if (this.destroyRef.destroyed) return;

    const element = this.viewport().nativeElement;
    const map = leaflet.map(element, { scrollWheelZoom: false, maxZoom: 19 });
    const observer = new ResizeObserver(() => map.invalidateSize());
    this.destroyRef.onDestroy(() => {
      observer.disconnect();
      map.remove();
    });
    observer.observe(element);

    map.attributionControl.setPrefix(false);
    map.createPane('location-coastline').style.zIndex = '190';
    const coastline = leaflet
      .polygon(solomonIslands, {
        pane: 'location-coastline',
        color: '#4d806a',
        fillColor: '#8ebca0',
        fillOpacity: 1,
        weight: 1,
        interactive: false,
      })
      .addTo(map);
    map.attributionControl.addAttribution(
      '<a href="https://www.naturalearthdata.com/">Natural Earth</a>'
    );
    leaflet
      .tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      })
      .addTo(map);
    map.fitBounds(coastline.getBounds(), { padding: [16, 16] });

    const pin = leaflet.circleMarker(map.getCenter(), {
      radius: 8,
      color: '#fff',
      fillColor: '#b02738',
      fillOpacity: 1,
      weight: 3,
      interactive: false,
    });
    map.on('click', ({ latlng }) => {
      const { lat, lng } = latlng.wrap();
      this.pinPlaced.emit({
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
      });
    });
    this.view.set({ map, pin });
  }
}
