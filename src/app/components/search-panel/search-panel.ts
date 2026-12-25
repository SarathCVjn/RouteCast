import {
  Component, ElementRef, Injector, OnInit, OnDestroy, afterNextRender, computed, inject, signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, filter, switchMap, take, of, map, Subject, forkJoin, Subscription } from 'rxjs';
import { TuiDay, TuiTime } from '@taiga-ui/cdk/date-time';
import { TuiButton, TuiCalendar, TuiIcon, TuiNotification, TuiTextfield } from '@taiga-ui/core';
import {
  TuiBadge, TuiButtonLoading, TuiComboBox, TuiDataListWrapper, TuiInputDate, TuiInputTime,
} from '@taiga-ui/kit';
import { MapService } from '../../services/map.service';
import { WeatherService } from '../../services/weather.service';
import { GeocodeSuggestion, RawRoute, RouteOption, WeatherSegment } from '../../models/route.model';
import { rainBand } from '../../models/rain-scale';
import { bestWeatherIndex } from '../../utils/departure-outlook';
import { sliceRoute } from '../../utils/route-timeline';
import { newSessionId } from '../../utils/place-search';
import { amountText, hazardLevel, precipitationNoun } from '../../utils/precipitation';
import { ROAD_LABELS, roadLevel, worstRoad } from '../../utils/road-condition';
import { MY_LOCATION_ID, SharedTrip, buildTripLink, parseTripLink } from '../../utils/trip-link';
import { DepartureOutlookComponent } from '../departure-outlook/departure-outlook';
import { WeatherLegendComponent } from '../weather-legend/weather-legend';

/** The combo box holds the typed text until a suggestion is picked. */
type Place = GeocodeSuggestion | string | null;

const DEPARTURE_PRESETS = [
  { id: 'now', label: 'Now', hours: 0 },
  { id: '1h', label: '+1 h', hours: 1 },
  { id: '3h', label: '+3 h', hours: 3 },
  { id: 'custom', label: 'Pick time', hours: 0 },
] as const;
type DepartureChoice = (typeof DEPARTURE_PRESETS)[number]['id'];

const NARROW_QUERY = '(max-width: 700px)';

@Component({
  selector: 'app-search-panel',
  imports: [
    FormsModule, TuiBadge, TuiButton, TuiButtonLoading, TuiCalendar, TuiComboBox,
    TuiDataListWrapper, TuiIcon, TuiInputDate, TuiInputTime, TuiNotification, TuiTextfield,
    WeatherLegendComponent, DepartureOutlookComponent,
  ],
  templateUrl: './search-panel.html',
  styleUrl: './search-panel.scss',
})
export class SearchPanelComponent implements OnInit, OnDestroy {
  private mapService = inject(MapService);
  private weatherService = inject(WeatherService);
  private subs = new Subscription();
  private injector = inject(Injector);
  private host: ElementRef<HTMLElement> = inject(ElementRef);
  private narrow = window.matchMedia(NARROW_QUERY);
  /** A collapsed panel must not stay collapsed (and inert) on a wide screen. */
  private onWidthChange = () => this.collapsed.set(false);

  private originSession = newSessionId();
  private destinationSession = newSessionId();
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

  readonly presets = DEPARTURE_PRESETS;
  departureChoice = signal<DepartureChoice>('now');
  editing = signal(false);
  locating = signal(false);

  /** What the loaded forecasts were fetched for. */
  searched = signal<{
    from: GeocodeSuggestion;
    to: GeocodeSuggestion;
    departure: Date;
  } | null>(null);

  /** Something worth knowing that is not an error. */
  notice = signal<string | null>(null);
  /** The link, shown when it could not be shared or copied for you. */
  manualLink = signal<string | null>(null);
  sharesMyLocation = computed(() => this.searched()?.from.id === MY_LOCATION_ID);

  showForm = computed(() => this.editing() || this.routeOptions().length === 0);
  selectedRoute = computed(() => this.routeOptions()[this.selectedRouteIndex()] ?? null);

  /** Some or all forecast requests failed for the loaded routes. */
  forecastProblem = computed(() => {
    const segments = this.routeOptions().flatMap((r) => r.weatherSegments);
    const failed = segments.filter((s) => s.failed).length;
    if (failed === 0) return null;
    return failed === segments.length
      ? "Couldn't load the forecast. Check your connection and try again."
      : "Some of the forecast couldn't load. Grey stretches have no data.";
  });

  /** The route with clearly the best weather, if there is one. */
  bestWeather = computed(() => {
    const routes = this.routeOptions();
    // The first outlook entry is the searched departure
    const index = bestWeatherIndex(routes.map((r) => r.outlook[0]));
    return index === null ? null : routes[index].index;
  });

  readonly placeName = (place: GeocodeSuggestion | string): string =>
    typeof place === 'string' ? place : place.place_name;

  ngOnInit(): void {
    this.narrow.addEventListener('change', this.onWidthChange);
    this.subs.add(
      this.suggestionsFor(this.originInput$, this.originSuggestions, () => this.originSession),
    );
    this.subs.add(
      this.suggestionsFor(
        this.destinationInput$,
        this.destinationSuggestions,
        () => this.destinationSession,
      ),
    );

    // When user clicks a route line on the map, sync with the panel
    this.subs.add(
      this.mapService.routeClicked$.subscribe((index) => this.selectRoute(index))
    );

    const linked = parseTripLink(window.location.search);
    if (linked) this.openSharedTrip(linked);
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.narrow.removeEventListener('change', this.onWidthChange);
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
    session: () => string,
  ): Subscription {
    return input$.pipe(
      debounceTime(350),
      distinctUntilChanged(),
      // catchError inside switchMap: one failed lookup must not end autocomplete
      switchMap((q) => q.length > 2
        ? this.mapService.suggest(q, session()).pipe(catchError(() => of([])))
        : of([]))
    ).subscribe((s) => target.set(s));
  }

  swapPlaces(): void {
    const origin = this.origin();
    this.originSuggestions.set([]);
    this.destinationSuggestions.set([]);
    this.origin.set(this.destination());
    this.destination.set(origin);
  }

  useMyLocation(): void {
    if (!navigator.geolocation) {
      this.error.set("This browser can't share your location.");
      return;
    }
    this.locating.set(true);
    this.error.set(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        this.locating.set(false);
        this.origin.set({
          id: MY_LOCATION_ID,
          place_name: 'My location',
          session: '',
          center: [coords.longitude, coords.latitude],
        });
      },
      () => {
        this.locating.set(false);
        this.error.set("Couldn't get your location. Allow location access or type a start.");
      },
      { timeout: 10000, maximumAge: 60000 },
    );
  }

  searchRoute(): void {
    const origin = this.origin();
    const destination = this.destination();
    if (!origin || typeof origin === 'string' || !destination || typeof destination === 'string') {
      this.fail('Pick both From and To from the suggestions.');
      return;
    }
    const departure = this.getDepartureDateTime();
    if (!departure) {
      this.fail('Enter a departure date and time.');
      return;
    }
    // A few minutes' grace: the picker has no seconds and filling the form takes a moment
    if (departure.getTime() < Date.now() - 5 * 60 * 1000) {
      this.fail('That departure time has passed. Pick a later one.');
      return;
    }

    this.isLoading.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.manualLink.set(null);
    this.routeOptions.set([]);
    this.mapService.clearRoute();

    let ends: [[number, number], [number, number]];
    forkJoin([this.mapService.locate(origin), this.mapService.locate(destination)]).pipe(
      switchMap((positions) => {
        ends = positions;
        return this.mapService.getDirections(...positions);
      }),
      switchMap((rawRoutes) => forkJoin(rawRoutes.map((r) => this.withWeather(r, departure)))),
    ).subscribe({
      next: (routes) => {
        // Looking up a position ends a search session
        this.originSession = newSessionId();
        this.destinationSession = newSessionId();
        this.searched.set({ from: origin, to: destination, departure });
        this.routeOptions.set(routes);
        this.selectedRouteIndex.set(0);
        this.editing.set(false);
        this.collapsed.set(false);
        this.isLoading.set(false);
        this.mapService.renderRoutes(routes, 0, departure);
        this.mapService.addRouteMarkers(...ends);
        this.fitMapAfterRender();
      },
      error: () => this.fail('Could not find a route. Check both places and try again.'),
    });
  }

  async shareTrip(): Promise<void> {
    const trip = this.searched();
    if (!trip) return;
    const page = window.location.origin + window.location.pathname;
    const url = buildTripLink(page, trip.from, trip.to, trip.departure);
    this.notice.set(null);
    this.manualLink.set(null);

    try {
      if (navigator.share) {
        await navigator.share({ title: 'RouteCast trip', url });
      } else {
        await navigator.clipboard.writeText(url);
        this.notice.set('Link copied.');
      }
    } catch (error) {
      // Closing the share sheet is not a failure
      if ((error as Error).name !== 'AbortError') this.manualLink.set(url);
    }
  }

  private openSharedTrip({ from, to, departure }: SharedTrip): void {
    this.origin.set(from);
    this.destination.set(to);

    const usable =
      departure !== null &&
      departure.getTime() > Date.now() &&
      departure.getTime() <= this.endOfForecast();
    if (usable) this.setDeparture(departure);

    // So that a later search followed by a reload does not bring this trip back
    window.history.replaceState(null, '', window.location.pathname);

    toObservable(this.mapService.mapReady, { injector: this.injector })
      .pipe(filter(Boolean), take(1))
      .subscribe(() => {
        this.searchRoute();
        if (departure && !usable) {
          this.notice.set(
            'The shared departure time is past or too far ahead, so this shows leaving now.',
          );
        }
      });
  }

  private setDeparture(departure: Date): void {
    this.departureDate.set(TuiDay.fromLocalNativeDate(departure));
    this.departureTime.set(new TuiTime(departure.getHours(), departure.getMinutes()));
    this.departureChoice.set('custom');
  }

  selectRoute(index: number): void {
    const searched = this.searched();
    // Ignore clicks on old lines while a new search is loading
    if (!searched || !this.routeOptions()[index]) return;
    this.selectedRouteIndex.set(index);
    this.mapService.renderRoutes(this.routeOptions(), index, searched.departure);
  }

  leaveAt(departure: Date): void {
    if (departure.getTime() > this.endOfForecast()) {
      this.error.set('That time is past the 7-day limit.');
      return;
    }
    this.setDeparture(departure);
    this.searchRoute();
  }

  private endOfForecast(): number {
    const { year, month, day } = this.maxDate;
    return new Date(year, month, day, 23, 59).getTime();
  }

  toggleCollapsed(): void {
    this.collapsed.set(!this.collapsed());
    this.fitMapAfterRender();
  }

  private fail(message: string): void {
    this.error.set(message);
    this.editing.set(true);
    this.isLoading.set(false);
  }

  private withWeather(route: RawRoute, departure: Date) {
    return this.weatherService.getWeatherAlongRoute(sliceRoute(route.steps), departure).pipe(
      map(({ segments, outlook }): RouteOption => {
        const peak = this.wettest(segments);
        const road = worstRoad(segments.map((s) => s.road));
        const roadStart = road ? segments.find((s) => s.road === road)! : null;
        return {
          ...route,
          weatherSegments: segments,
          outlook,
          worst: this.mostSerious(segments),
          road,
          roadTime: roadStart ? new Date(departure.getTime() + roadStart.startSec * 1000) : null,
          peakRain: peak?.rainProbability ?? null,
          peakTime: peak ? new Date(departure.getTime() + peak.startSec * 1000) : null,
        };
      }),
    );
  }

  private wettest(segments: WeatherSegment[]): WeatherSegment | null {
    return segments.reduce<WeatherSegment | null>(
      (best, s) =>
        s.rainProbability !== null && s.rainProbability > (best?.rainProbability ?? -1) ? s : best,
      null,
    );
  }

  private mostSerious(segments: WeatherSegment[]): WeatherSegment | null {
    const rank = (s: WeatherSegment) => [s.condition!.severity, s.rainProbability!, s.precipitation ?? 0];
    return (
      segments
        .filter((s) => s.condition)
        .sort((a, b) => {
          const [x, y] = [rank(a), rank(b)];
          return y[0] - x[0] || y[1] - x[1] || y[2] - x[2];
        })[0] ?? null
    );
  }

  private fitMapAfterRender(): void {
    afterNextRender(
      () => {
        const panel = this.host.nativeElement;
        const covered = this.narrow.matches
          ? { left: 0, bottom: this.collapsed() ? 64 : panel.offsetHeight }
          : { left: panel.offsetWidth, bottom: 0 };
        this.mapService.fitAllRoutesToView(this.routeOptions(), covered);
      },
      { injector: this.injector },
    );
  }

  private getDepartureDateTime(): Date | null {
    const choice = this.departureChoice();
    if (choice !== 'custom') {
      const hours = this.presets.find((p) => p.id === choice)!.hours;
      return new Date(Date.now() + hours * 60 * 60 * 1000);
    }
    const day = this.departureDate();
    const time = this.departureTime();
    if (!day || !time) return null;
    return new Date(day.year, day.month, day.day, time.hours, time.minutes);
  }

  noun(route: RouteOption): string {
    return precipitationNoun(route.weatherSegments);
  }

  readonly roadLabels = ROAD_LABELS;

  /** Whether what is on the road matters at least as much as what is falling. */
  roadFirst(route: RouteOption): boolean {
    return route.road !== null && roadLevel(route.road) >= hazardLevel(route.worst?.condition ?? null);
  }

  verdict(route: RouteOption): string {
    if (route.peakRain === null) return 'No forecast for this trip';
    if (this.roadFirst(route)) return ROAD_LABELS[route.road!];
    if (route.worst) {
      const chance = route.worst.rainProbability! > 45 ? 'likely' : 'possible';
      return `${route.worst.condition!.label} ${chance}`;
    }
    const noun = this.noun(route);
    return rainBand(route.peakRain)
      .verdict.replace('Rain', noun[0].toUpperCase() + noun.slice(1))
      .replace('rain', noun);
  }

  /** When and how hard the most serious stretch is, then the peak chance. */
  detail(route: RouteOption): string {
    const { worst, peakRain } = route;
    if (this.roadFirst(route)) {
      return `on the road from ${this.formatTime(route.roadTime!)} · peak chance ${peakRain}%`;
    }
    if (!worst) return `peak ${peakRain}% around ${this.formatTime(route.peakTime!)}`;
    const departure = this.searched()!.departure.getTime();
    const time = this.formatTime(new Date(departure + worst.startSec * 1000));
    const amount = amountText(worst.condition!.snow, worst.precipitation, worst.snowfall);
    return `around ${time}${amount && ', ' + amount} · peak chance ${peakRain}%`;
  }

  formatTime(date: Date): string {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  formatDay(date: Date): string {
    return date.toDateString() === new Date().toDateString()
      ? 'Today'
      : date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  }

  arrival(route: RouteOption): string {
    return this.formatTime(new Date(this.searched()!.departure.getTime() + route.duration * 1000));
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
}
