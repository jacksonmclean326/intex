import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import type {
  LatLngBounds,
  LayerGroup,
  Map as LeafletMap,
  Popup,
} from 'leaflet';
import type { ImpactPoint } from '../../../utils/our-work.types';
import { pillars } from '../../pages/our-work/pillars';
import { WorkPhotoComponent } from '../work-photo/work-photo.component';
import { solomonIslands } from './solomon-islands';

type MapLocation = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  points: ImpactPoint[];
};

type MapView = {
  leaflet: typeof import('leaflet');
  map: LeafletMap;
  markers: LayerGroup;
  bounds: LatLngBounds;
  popup: Popup;
};

@Component({
  selector: 'app-impact-map',
  imports: [MatButton, RouterLink, WorkPhotoComponent],
  templateUrl: './impact-map.component.html',
  styleUrl: './impact-map.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class ImpactMapComponent {
  readonly points = input.required<ImpactPoint[]>();
  readonly loading = input(false);
  readonly unavailable = input(false);

  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly viewport =
    viewChild.required<ElementRef<HTMLDivElement>>('viewport');
  private readonly preview =
    viewChild.required<ElementRef<HTMLElement>>('preview');
  private readonly view = signal<MapView | undefined>(undefined);
  private readonly selectedId = signal<string | undefined>(undefined);

  protected readonly pillars = pillars;
  protected readonly mapUnavailable = signal(false);
  protected readonly locations = computed(() => {
    const groups = new Map<string, MapLocation>();

    for (const point of this.points()) {
      const { latitude, longitude } = point;
      const key = `${latitude},${longitude}`;
      const group = groups.get(key);
      if (group) group.points.push(point);
      else {
        groups.set(key, {
          id: key,
          name: point.locationName,
          latitude,
          longitude,
          points: [point],
        });
      }
    }

    return [...groups.values()];
  });
  protected readonly activeLocation = computed(() =>
    this.locations().find(location => location.id === this.selectedId())
  );
  protected readonly projectsAtLocation = computed(() => {
    const projects = new Map<string, ImpactPoint>();
    for (const point of this.activeLocation()?.points ?? []) {
      const existing = projects.get(point.projectId);
      if (!existing || (!existing.photo && point.photo)) {
        projects.set(point.projectId, point);
      }
    }
    return [...projects.values()];
  });

  constructor() {
    afterNextRender(() => {
      this.initialize().catch(() => {
        this.mapUnavailable.set(true);
      });
    });

    effect(() => {
      const view = this.view();
      if (view) this.renderMarkers(view, this.locations());
    });

    effect(onCleanup => {
      const view = this.view();
      const location = this.activeLocation();
      if (!view) return;
      if (!location) {
        view.map.closePopup();
        return;
      }

      const render = afterNextRender(
        () => {
          view.popup
            .setLatLng([location.latitude, location.longitude])
            .setContent(this.preview().nativeElement)
            .openOn(view.map);
        },
        { injector: this.injector }
      );
      onCleanup(() => {
        render.destroy();
      });
    });

    this.destroyRef.onDestroy(() => this.view()?.map.remove());
  }

  protected resetView() {
    const view = this.view();
    if (view) {
      view.map.closePopup();
      view.map.fitBounds(view.bounds, { padding: [20, 20] });
    }
  }

  protected selectLocation(location: MapLocation, center = false) {
    this.selectedId.set(location.id);
    if (center) {
      this.view()?.map.panTo([location.latitude, location.longitude]);
    }
  }

  private async initialize() {
    const leaflet = await import('leaflet/dist/leaflet-src.esm.js');
    if (this.destroyRef.destroyed) return;

    const map = leaflet.map(this.viewport().nativeElement, {
      preferCanvas: true,
      scrollWheelZoom: false,
      zoomSnap: 0.25,
      maxZoom: 12,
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
    const bounds = coastline.getBounds();
    map.attributionControl.setPrefix(false);
    map.attributionControl.addAttribution(
      '<a href="https://www.naturalearthdata.com/">Natural Earth</a>'
    );
    const markers = leaflet.layerGroup().addTo(map);
    const popup = leaflet.popup({
      className: 'impact-map-popup',
      offset: [0, -10],
    });
    const resizePopup = () => {
      const size = map.getSize();
      const width = Math.min(280, size.x - 54);
      popup.options.minWidth = width;
      popup.options.maxWidth = width;
      popup.options.maxHeight = Math.min(260, size.y - 70);
      popup.update();
    };
    map.on('resize', resizePopup);
    map.on('popupclose', () => {
      this.selectedId.set(undefined);
    });
    resizePopup();
    this.view.set({ leaflet, map, markers, bounds, popup });
    this.resetView();
  }

  private renderMarkers(
    { leaflet, markers }: MapView,
    locations: MapLocation[]
  ) {
    markers.clearLayers();
    for (const location of locations) {
      const { latitude, longitude, points } = location;
      const isBusiness = points.every(point => point.kind === 'business');
      const icon = leaflet.divIcon({
        className: isBusiness
          ? 'impact-map-pin impact-map-pin--business'
          : 'impact-map-pin',
        html: '',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const marker = leaflet
        .marker([latitude, longitude], { icon })
        .addTo(markers);
      const selectLocation = () => {
        this.selectLocation(location);
      };

      marker.on({ mouseover: selectLocation, click: selectLocation });
      const element = marker.getElement();
      element?.setAttribute(
        'aria-label',
        [...new Set(points.map(point => point.name))].join(', ')
      );
      element?.addEventListener('focus', selectLocation);
    }
  }
}
