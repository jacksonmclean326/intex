// The map groups projects by coordinates and opens a usable preview for each marker.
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
  hasBusinesses: boolean;
  hasProjects: boolean;
  projects: ImpactPoint[];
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
  private readonly selectedProjectId = signal<string | undefined>(undefined);

  protected readonly pillars = pillars;
  protected readonly mapUnavailable = signal(false);
  protected readonly locations = computed(() => {
    const groups = new Map<
      string,
      Omit<MapLocation, 'projects'> & { projects: Map<string, ImpactPoint> }
    >();

    for (const point of this.points()) {
      const { latitude, longitude } = point;
      // Projects at the same coordinates share a marker but stay separate in its popup.
      const key = `${latitude},${longitude}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          id: key,
          name: point.locationName,
          latitude,
          longitude,
          hasBusinesses: false,
          hasProjects: false,
          projects: new Map(),
        };
        groups.set(key, group);
      }

      group.hasBusinesses ||= point.kind === 'business';
      group.hasProjects ||= point.kind === 'project';
      const existing = group.projects.get(point.projectId);
      if (!existing || (!existing.photo && point.photo)) {
        group.projects.set(point.projectId, point);
      }
    }

    return [...groups.values()].map(group => ({
      ...group,
      projects: [...group.projects.values()],
    }));
  });
  protected readonly activeLocation = computed(() =>
    this.locations().find(location => location.id === this.selectedId())
  );
  protected readonly projectIndex = computed(() => {
    const selectedId = this.selectedProjectId();
    const index = this.activeLocation()?.projects.findIndex(
      project => project.projectId === selectedId
    );
    return Math.max(0, index ?? 0);
  });
  protected readonly activeProject = computed(
    () => this.activeLocation()?.projects[this.projectIndex()]
  );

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
      const project = this.activeProject();
      if (!view) return;
      if (!location || !project) {
        view.map.closePopup();
        return;
      }

      const render = afterNextRender(
        () => {
          const coordinates: [number, number] = [
            location.latitude,
            location.longitude,
          ];
          if (!view.popup.isOpen()) {
            view.popup.setLatLng(coordinates).openOn(view.map);
            return;
          }

          if (!view.popup.getLatLng()?.equals(coordinates)) {
            view.popup.setLatLng(coordinates);
          }
          this.updatePopup(view.popup);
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
    if (this.selectedId() !== location.id) {
      this.selectedProjectId.set(undefined);
      this.selectedId.set(location.id);
    }
    if (center) {
      this.view()?.map.panTo([location.latitude, location.longitude]);
    }
  }

  protected stepProject(direction: -1 | 1) {
    const projects = this.activeLocation()?.projects;
    if (!projects?.length) return;

    const index =
      (this.projectIndex() + direction + projects.length) % projects.length;
    this.selectedProjectId.set(projects[index]?.projectId);
  }

  private updatePopup(popup: Popup) {
    const preview = this.preview().nativeElement;
    const focused = preview.ownerDocument.activeElement;
    popup.update();
    if (focused instanceof HTMLElement && preview.contains(focused)) {
      focused.focus({ preventScroll: true });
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
    const popup = leaflet
      .popup({ className: 'impact-map-popup', offset: [0, -10] })
      .setContent(this.preview().nativeElement);
    const resizePopup = () => {
      const size = map.getSize();
      const width = Math.min(280, size.x - 54);
      popup.options.minWidth = width;
      popup.options.maxWidth = width;
      popup.options.maxHeight = Math.min(260, size.y - 70);
      this.updatePopup(popup);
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
    { leaflet, map, markers, popup }: MapView,
    locations: MapLocation[]
  ) {
    markers.clearLayers();
    for (const location of locations) {
      const { latitude, longitude, projects, hasBusinesses, hasProjects } =
        location;
      const count = projects.length;
      const classNames = ['impact-map-pin'];
      if (hasBusinesses && !hasProjects)
        classNames.push('impact-map-pin--business');
      if (hasBusinesses && hasProjects)
        classNames.push('impact-map-pin--mixed');
      if (count > 1) classNames.push('impact-map-pin--group');
      const icon = leaflet.divIcon({
        className: classNames.join(' '),
        html:
          count > 1
            ? `<span aria-hidden="true">${Math.min(99, count)}${count > 99 ? '+' : ''}</span>`
            : '',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const marker = leaflet
        .marker([latitude, longitude], { icon })
        .addTo(markers);
      const selectLocation = () => {
        this.selectLocation(location);
      };
      const openLocation = () => {
        selectLocation();
        popup.setLatLng([latitude, longitude]).openOn(map);
      };

      marker.on({ mouseover: selectLocation, click: openLocation });
      const element = marker.getElement();
      const markerDescription =
        count > 1
          ? hasBusinesses && hasProjects
            ? `${count} projects and businesses`
            : `${count} ${hasBusinesses ? 'businesses' : 'projects'}`
          : `${projects[0]?.name ?? location.name}${hasBusinesses ? ', business' : ''}`;
      element?.setAttribute(
        'aria-label',
        `${location.name}, ${markerDescription}`
      );
      element?.addEventListener('focus', selectLocation);
      element?.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        selectLocation();
        const focusPreview = () => {
          this.preview()
            .nativeElement.querySelector<HTMLElement>('button, a[href]')
            ?.focus({ preventScroll: true });
        };
        if (popup.isOpen()) focusPreview();
        else map.once('popupopen', focusPreview);
      });
    }
  }
}
