import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, debounceTime, distinctUntilChanged, switchMap, of, map, Subject, forkJoin, Subscription } from 'rxjs';
import { TuiDay, TuiTime } from '@taiga-ui/cdk/date-time';
import { TuiButton, TuiCalendar, TuiIcon, TuiNotification, TuiTextfield } from '@taiga-ui/core';
import {
  TuiBadge, TuiButtonLoading, TuiComboBox, TuiDataListWrapper, TuiInputDate, TuiInputTime,
} from '@taiga-ui/kit';
import { MapService } from '../../services/map.service';
import { WeatherService } from '../../services/weather.service';
import { GeocodeSuggestion, MapboxStep, RouteOption, WeatherSegment } from '../../models/route.model';
import { WeatherLegendComponent } from '../weather-legend/weather-legend';

/** The combo box holds the typed text until a suggestion is picked. */
type Place = GeocodeSuggestion | string | null;

@Component({
  selector: 'app-search-panel',
  imports: [
    FormsModule, TuiBadge, TuiButton, TuiButtonLoading, TuiCalendar, TuiComboBox,
    TuiDataListWrapper, TuiIcon, TuiInputDate, TuiInputTime, TuiNotification, TuiTextfield,
    WeatherLegendComponent,
  ],
  templateUrl: './search-panel.html',
  styleUrl: './search-panel.scss',
})
export class SearchPanelComponent implements OnInit, OnDestroy {
  private mapService = inject(MapService);
  private weatherService = inject(WeatherService);
  private subs = new Subscription();

  private originInput$ = new Subject<string>();
  private destinationInput$ = new Subject<string>();

  origin = signal<Place>(null);
  destination = signal<Place>(null);
  originSuggestions = signal<GeocodeSuggestion[]>([]);
  destinationSuggestions = signal<GeocodeSuggestion[]>([]);

  readonly minDate = TuiDay.currentLocal();
  readonly maxDate = TuiDay.currentLocal().append({ day: 6 });

  departureDate = signal<TuiDay | null>(TuiDay.currentLocal());
  departureTime = signal<TuiTime | null>(TuiTime.currentLocal());

  isLoading = signal(false);
  error = signal<string | null>(null);
  routeOptions = signal<RouteOption[]>([]);
  selectedRouteIndex = signal(0);
  /** Only has a visible effect on narrow screens. */
  collapsed = signal(false);

  /** Departure time the loaded forecasts were fetched for. */
  private searchedDeparture = new Date();

  readonly placeName = (place: GeocodeSuggestion | string): string =>
    typeof place === 'string' ? place : place.place_name;

  ngOnInit(): void {
    this.subs.add(this.suggestionsFor(this.originInput$, this.originSuggestions));
    this.subs.add(this.suggestionsFor(this.destinationInput$, this.destinationSuggestions));

    // When user clicks a route line on the map, sync with the panel
    this.subs.add(
      this.mapService.routeClicked$.subscribe((index) => this.selectRoute(index))
    );
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  onOriginInput(event: Event): void {
    this.originInput$.next((event.target as HTMLInputElement).value);
  }

  onDestinationInput(event: Event): void {
    this.destinationInput$.next((event.target as HTMLInputElement).value);
  }

  private suggestionsFor(
    input$: Subject<string>,
    target: { set(value: GeocodeSuggestion[]): void },
  ): Subscription {
    return input$.pipe(
      debounceTime(350),
      distinctUntilChanged(),
      // catchError inside switchMap: one failed lookup must not end autocomplete
      switchMap((q) => q.length > 2
        ? this.mapService.geocode(q).pipe(catchError(() => of([])))
        : of([]))
    ).subscribe((s) => target.set(s));
  }

  searchRoute(): void {
    const origin = this.origin();
    const destination = this.destination();
    if (!origin || typeof origin === 'string' || !destination || typeof destination === 'string') {
      this.error.set('Please select origin and destination from the dropdown suggestions.');
      return;
    }
    const departureTime = this.getDepartureDateTime();
    if (!departureTime) {
      this.error.set('Please enter a departure date and time.');
      return;
    }

    this.isLoading.set(true);
    this.error.set(null);
    this.routeOptions.set([]);

    this.mapService.getDirections(origin.center, destination.center).pipe(
      switchMap((rawRoutes) => {
        // Fetch weather for ALL routes in parallel with ETA-accurate waypoints
        const requests = rawRoutes.map((route) => {
          const waypoints = this.extractWaypoints(route.steps, departureTime);
          return this.weatherService.getWeatherAlongRoute(waypoints).pipe(
            map((weatherSegments) => ({
              ...route,
              weatherSegments,
              avgRainProbability: this.averageRain(weatherSegments),
            } as RouteOption))
          );
        });
        return forkJoin(requests);
      })
    ).subscribe({
      next: (routes) => {
        this.searchedDeparture = departureTime;
        this.routeOptions.set(routes);
        this.selectedRouteIndex.set(0);
        this.mapService.clearRoute();
        this.mapService.renderRoutes(routes, 0, departureTime);
        this.mapService.addRouteMarkers(origin.center, destination.center);
        this.mapService.fitAllRoutesToView(routes);
        this.isLoading.set(false);
      },
      error: () => {
        this.error.set('Could not find route. Please check your inputs and try again.');
        this.isLoading.set(false);
      },
    });
  }

  selectRoute(index: number): void {
    // Old lines stay clickable on the map while a new search is loading
    if (!this.routeOptions()[index]) return;
    this.selectedRouteIndex.set(index);
    this.mapService.renderRoutes(this.routeOptions(), index, this.searchedDeparture);
  }

  private getDepartureDateTime(): Date | null {
    const day = this.departureDate();
    const time = this.departureTime();
    if (!day || !time) return null;
    return new Date(day.year, day.month, day.day, time.hours, time.minutes);
  }

  routeLabel(route: RouteOption, allRoutes: RouteOption[]): string {
    const fastest = allRoutes.reduce((a, b) => a.duration < b.duration ? a : b);
    const shortest = allRoutes.reduce((a, b) => a.distance < b.distance ? a : b);
    if (route.index === fastest.index) return 'Fastest';
    if (route.index === shortest.index) return 'Shortest';
    return 'Alternative';
  }

  formatDistance(metres: number): string {
    return metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.round(metres)} m`;
  }

  formatDuration(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  /**
   * Samples up to maxWaypoints evenly along the route steps.
   * Each waypoint gets the ETA based on cumulative driving time from departure.
   */
  private extractWaypoints(steps: MapboxStep[], departureTime: Date, maxWaypoints = 12) {
    const stride = Math.max(1, Math.floor(steps.length / maxWaypoints));
    const waypoints: { coordinates: [number, number]; arrivalTime: Date }[] = [];
    let cumulativeMs = 0;

    for (let i = 0; i < steps.length; i++) {
      if (i % stride === 0) {
        const coords = steps[i].geometry.coordinates;
        const midCoord = coords[Math.floor(coords.length / 2)];
        waypoints.push({
          coordinates: midCoord,
          arrivalTime: new Date(departureTime.getTime() + cumulativeMs),
        });
      }
      cumulativeMs += steps[i].duration * 1000;
    }
    return waypoints;
  }

  private averageRain(segments: WeatherSegment[]): number | null {
    const values = segments.map((s) => s.rainProbability).filter((v) => v !== null);
    if (values.length === 0) return null;
    return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
  }
}
