import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import mapboxgl from 'mapbox-gl';
import { NO_DATA_COLOR } from '../models/rain-scale';
import { SearchBoxSuggestion, addsToName, isTownFor, toSuggestions } from '../utils/place-search';
import { amountText } from '../utils/precipitation';
import { ROAD_LABELS } from '../utils/road-condition';
import { environment } from '../../environments/environment';
import { GeocodeSuggestion, RawRoute, RouteOption } from '../models/route.model';

const SEARCH_URL = 'https://api.mapbox.com/search/searchbox/v1';

@Injectable({ providedIn: 'root' })
export class MapService {
  private http = inject(HttpClient);
  private map: mapboxgl.Map | null = null;
  private positions = new Map<string, [number, number]>();
  private originMarker: mapboxgl.Marker | null = null;
  private destinationMarker: mapboxgl.Marker | null = null;
  private hoverPopup: mapboxgl.Popup | null = null;
  private routeLabels: { marker: mapboxgl.Marker; priority: number }[] = [];

  readonly mapReady = signal(false);
  readonly routeClicked$ = new Subject<number>();

  initMap(containerId: string): void {
    (mapboxgl as any).accessToken = environment.mapboxToken;

    this.map = new mapboxgl.Map({
      container: containerId,
      style: 'mapbox://styles/mapbox/dark-v11',
      center: [0, 20],
      zoom: 2,
      attributionControl: false,
      // The panel covers the bottom of the screen on phones; the logo must stay visible
      logoPosition: window.matchMedia('(max-width: 700px)').matches ? 'top-left' : 'bottom-left',
    });

    this.map.addControl(new mapboxgl.NavigationControl(), 'top-right');
    this.map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'top-right');

    this.map.on('load', () => {
      this.mapReady.set(true);
      this.setupHoverInteraction();
      this.setupRouteClickInteraction();
      this.map!.on('moveend', () => this.hideOverlappingLabels());
      this.centerOnUserLocation();
    });
  }

  private centerOnUserLocation(): void {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // A shared trip can be on screen before the position arrives
        if (this.map!.getSource('route-selected')) return;
        this.map!.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: 10,
          speed: 1.4,
        });
      },
      (err) => console.error('Geolocation error:', err.code, err.message),
      { timeout: 10000, maximumAge: 60000 }
    );
  }

  suggest(query: string, session: string): Observable<GeocodeSuggestion[]> {
    const search = (types: string, limit: number, language: { language?: string } = {}) =>
      this.http
        .get<{ suggestions: SearchBoxSuggestion[] }>(`${SEARCH_URL}/suggest`, {
          params: {
            q: query,
            session_token: session,
            access_token: environment.mapboxToken,
            types,
            limit,
            ...language,
          },
        })
        .pipe(map((res) => res.suggestions));

    return search('place,address,poi', 8).pipe(
      switchMap((results) => {
        if (results.some((r) => isTownFor(r, query))) return of(results);
        // Businesses can crowd the town out altogether, as with "geneva switzerland"
        // In English, so that "Genève" still matches what was typed
        return search('place', 3, { language: 'en' }).pipe(
          map((towns) => [
            // Without a region typed, a town named like a landmark would displace the landmark
            ...towns.filter((t) => isTownFor(t, query) && addsToName(t, query)),
            ...results,
          ]),
          catchError(() => of(results)),
        );
      }),
      map((results) => toSuggestions(results, query, session)),
    );
  }

  /** Where a chosen place is. Suggestions come without coordinates. */
  locate(place: GeocodeSuggestion): Observable<[number, number]> {
    const known = place.center ?? this.positions.get(place.id);
    if (known) return of(known);

    return this.http
      .get<any>(`${SEARCH_URL}/retrieve/${encodeURIComponent(place.id)}`, {
        params: { session_token: place.session, access_token: environment.mapboxToken },
      })
      .pipe(
        map((res) => res.features[0].geometry.coordinates as [number, number]),
        tap((position) => this.positions.set(place.id, position)),
      );
  }

  getDirections(origin: [number, number], destination: [number, number]): Observable<RawRoute[]> {
    const coords = `${origin[0]},${origin[1]};${destination[0]},${destination[1]}`;
    const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${coords}?geometries=geojson&steps=true&overview=full&alternatives=true&access_token=${environment.mapboxToken}`;

    return this.http.get<any>(url).pipe(
      map((res) =>
        res.routes.map((route: any, index: number) => ({
          index,
          distance: route.distance,
          duration: route.duration,
          steps: route.legs[0].steps,
        }))
      )
    );
  }

  renderRoutes(routes: RouteOption[], selectedIndex: number, departureTime: Date): void {
    if (!this.map) return;
    this.clearRouteLayers();

    // --- Unselected routes (gray, drawn first so they sit below) ---
    const otherRoutes = routes.filter((_, i) => i !== selectedIndex);
    if (otherRoutes.length > 0) {
      const features = otherRoutes.map((r) => ({
        type: 'Feature' as const,
        properties: { routeIndex: r.index },
        geometry: {
          type: 'LineString' as const,
          coordinates: r.steps.flatMap((s) => s.geometry.coordinates),
        },
      }));

      this.map.addSource('routes-other', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features },
      });
      this.map.addLayer({
        id: 'routes-other-line',
        type: 'line',
        source: 'routes-other',
        paint: { 'line-color': '#888', 'line-width': 5, 'line-opacity': 0.45 },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      });
    }

    // --- Selected route (weather colors, drawn on top) ---
    const selected = routes[selectedIndex];
    const selectedFeatures = selected.weatherSegments.map((segment) => ({
      type: 'Feature' as const,
      properties: {
        color: segment.color,
        rainProbability: segment.rainProbability,
        temperature: segment.temperature,
        condition: segment.condition?.label ?? '',
        precipitation: segment.precipitation,
        snowfall: segment.snowfall,
        snow: segment.condition?.snow ?? false,
        road: segment.road ? ROAD_LABELS[segment.road] : '',
        arrivalTime: this.formatTime(departureTime, segment.startSec),
      },
      geometry: { type: 'LineString' as const, coordinates: segment.line },
    }));

    this.map.addSource('route-selected', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: selectedFeatures },
    });
    this.map.addLayer({
      id: 'route-selected-casing',
      type: 'line',
      source: 'route-selected',
      paint: { 'line-color': '#000', 'line-width': 11, 'line-opacity': 0.6 },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    });
    this.map.addLayer({
      id: 'route-selected-line',
      type: 'line',
      source: 'route-selected',
      paint: { 'line-color': ['get', 'color'], 'line-width': 6 },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    });

    this.addRouteLabels(selected, departureTime);
  }

  addRouteMarkers(origin: [number, number], destination: [number, number]): void {
    if (!this.map) return;
    this.originMarker?.remove();
    this.destinationMarker?.remove();

    const originEl = document.createElement('div');
    originEl.innerHTML = `<div style="
      width:20px;height:20px;background:#4285F4;
      border:3px solid #fff;border-radius:50%;
      box-shadow:0 2px 8px rgba(0,0,0,0.55);cursor:default;
    "></div>`;
    this.originMarker = new mapboxgl.Marker({ element: originEl, anchor: 'center' })
      .setLngLat(origin)
      .addTo(this.map);

    this.destinationMarker = new mapboxgl.Marker({ color: '#EA4335' })
      .setLngLat(destination)
      .addTo(this.map);
  }

  /** `covered` is the part of the map hidden behind the panel. */
  fitAllRoutesToView(routes: RouteOption[], covered: { left: number; bottom: number }): void {
    if (!this.map || routes.length === 0) return;
    const allCoords: [number, number][] = routes.flatMap((r) =>
      r.steps.flatMap((s) => s.geometry.coordinates)
    );
    const bounds = allCoords.reduce(
      (b, coord) => b.extend(coord),
      new mapboxgl.LngLatBounds(allCoords[0], allCoords[0])
    );
    const { clientHeight, clientWidth } = this.map.getContainer();
    this.map.fitBounds(bounds, {
      padding: {
        top: 70,
        bottom: Math.min(covered.bottom + 30, clientHeight - 130),
        left: Math.min(covered.left + 50, clientWidth - 200),
        right: 60,
      },
      maxZoom: 14,
    });
  }

  clearRoute(): void {
    this.clearRouteLayers();
    this.originMarker?.remove();
    this.destinationMarker?.remove();
    this.hoverPopup?.remove();
    this.originMarker = null;
    this.destinationMarker = null;
  }

  private clearRouteLayers(): void {
    if (!this.map) return;
    ['route-selected-line', 'route-selected-casing', 'routes-other-line'].forEach((id) => {
      if (this.map!.getLayer(id)) this.map!.removeLayer(id);
    });
    ['route-selected', 'routes-other'].forEach((id) => {
      if (this.map!.getSource(id)) this.map!.removeSource(id);
    });
    this.routeLabels.forEach((l) => l.marker.remove());
    this.routeLabels = [];
  }

  /** Labels only the start, the finish and the points where the rain band changes. */
  private addRouteLabels(route: RouteOption, departureTime: Date): void {
    const segments = route.weatherSegments;
    if (!this.map || segments.length === 0) return;

    const first = segments[0];
    const last = segments[segments.length - 1];
    // Lower priority number wins when two labels would overlap
    const labels = [
      { coord: first.line[0], sec: 0, segment: first, priority: 0, lift: 14 },
      { coord: last.line[last.line.length - 1], sec: route.duration, segment: last, priority: 0, lift: 42 }, // clears the destination pin
      ...segments
        .filter(
          (segment, i) =>
            i > 0 &&
            (segment.color !== segments[i - 1].color ||
              segment.condition?.label !== segments[i - 1].condition?.label ||
              segment.road !== segments[i - 1].road),
        )
        .map((segment) => ({
          coord: segment.line[0],
          sec: segment.startSec,
          segment,
          // Where rain, snow or ice sets in matters more than the start and finish
          priority:
            segment.condition || segment.road
              ? -Math.max(segment.condition?.severity ?? 0, segment.road === 'ice' ? 8 : 4)
              : 1,
          lift: 4,
        })),
    ];

    for (const label of labels) {
      const el = document.createElement('div');
      el.className = 'route-label';
      el.innerHTML = `
        <span class="route-label-rain">
          <span class="rain-dot" style="background:${label.segment.color}"></span>
          ${this.formatRain(label.segment.rainProbability)}
        </span>
        ${label.segment.condition ? `<span>${label.segment.condition.snow ? '❄︎ ' : ''}${label.segment.condition.label}</span>` : ''}
        ${label.segment.road ? `<span>⚠︎ ${ROAD_LABELS[label.segment.road]}</span>` : ''}
        <span>${this.formatTemperature(label.segment.temperature)} · ${this.formatTime(departureTime, label.sec)}</span>`;
      const marker = new mapboxgl.Marker({ element: el, anchor: 'bottom', offset: [0, -label.lift] })
        .setLngLat(label.coord)
        .addTo(this.map);
      this.routeLabels.push({ marker, priority: label.priority });
    }
    this.hideOverlappingLabels();
  }

  private hideOverlappingLabels(): void {
    const kept: DOMRect[] = [];
    [...this.routeLabels]
      .sort((a, b) => a.priority - b.priority)
      .forEach(({ marker }) => {
        const el = marker.getElement();
        el.style.visibility = 'visible';
        const r = el.getBoundingClientRect();
        const overlaps = kept.some(
          (k) => r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top,
        );
        if (overlaps) el.style.visibility = 'hidden';
        else kept.push(r);
      });
  }

  private formatTime(departure: Date, offsetSec: number): string {
    return new Date(departure.getTime() + offsetSec * 1000).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  // Registered once: layer listeners outlive the layer, so adding them per render would stack them
  private setupRouteClickInteraction(): void {
    if (!this.map) return;
    this.map.on('click', 'routes-other-line', (e) => {
      const idx = e.features?.[0]?.properties?.['routeIndex'];
      if (idx != null) this.routeClicked$.next(Number(idx));
    });
    this.map.on('mouseenter', 'routes-other-line', () => {
      this.map!.getCanvas().style.cursor = 'pointer';
    });
    this.map.on('mouseleave', 'routes-other-line', () => {
      this.map!.getCanvas().style.cursor = '';
    });
  }

  private setupHoverInteraction(): void {
    if (!this.map) return;
    this.hoverPopup = new mapboxgl.Popup({
      closeButton: false,
      closeOnClick: false,
      className: 'weather-popup',
      offset: 12,
    });

    const showDetails = (e: mapboxgl.MapMouseEvent) => {
      this.map!.getCanvas().style.cursor = 'pointer';
      const feature = e.features?.[0];
      if (!feature?.properties) return;
      const rain = this.formatRain(feature.properties['rainProbability']);
      const temp = this.formatTemperature(feature.properties['temperature']);
      const condition = feature.properties['condition'];
      const snow = feature.properties['snow'] === true;
      const amount = amountText(
        snow,
        feature.properties['precipitation'] ?? null,
        feature.properties['snowfall'] ?? null,
      );
      // These strings come from our own tables, so they are safe in the popup markup
      const falling = condition
        ? ` &middot; ${snow ? '❄︎ ' : ''}${condition}${amount && ' ' + amount}`
        : '';
      const road = feature.properties['road'] ? ` &middot; ⚠︎ ${feature.properties['road']}` : '';
      const color = feature.properties['color'] ?? NO_DATA_COLOR;
      const time = feature.properties['arrivalTime'] ?? '';
      this.hoverPopup!
        .setLngLat(e.lngLat)
        .setHTML(
          `<div class="weather-popup-content">
            <span class="rain-dot" style="background:${color}"></span>
            Chance: <strong>${rain}</strong>${falling}${road} &middot; ${temp}${time ? ` &middot; ${time}` : ''}
          </div>`
        )
        .addTo(this.map!);
    };
    this.map.on('mousemove', 'route-selected-line', showDetails);
    this.map.on('click', 'route-selected-line', showDetails);

    this.map.on('mouseleave', 'route-selected-line', () => {
      this.map!.getCanvas().style.cursor = '';
      this.hoverPopup?.remove();
    });
  }

  private formatRain(value: number | null | undefined): string {
    return typeof value === 'number' ? `${Math.round(value)}%` : 'No data';
  }

  private formatTemperature(value: number | null | undefined): string {
    return typeof value === 'number' ? `${Math.round(value)}°C` : '–';
  }
}
