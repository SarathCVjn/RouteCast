import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouteSlice } from '../utils/route-timeline';
import { RouteWeather, WeatherService } from './weather.service';

const HOUR = 3600;
const departure = new Date('2030-01-01T00:00:00Z');
const start = departure.getTime() / 1000;

const slice = (lon: number, midSec: number): RouteSlice => ({
  line: [],
  midpoint: [lon, 50],
  startSec: midSec,
  midSec,
});

/** Hourly data from departure, with one rain value per hour. */
const location = (...rain: (number | null)[]) => ({
  hourly: {
    time: rain.map((_, i) => start + i * HOUR),
    precipitation_probability: rain,
    temperature_2m: rain.map((_, i) => i),
  },
});

describe('WeatherService', () => {
  let service: WeatherService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(WeatherService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function load(slices: RouteSlice[]) {
    let result!: RouteWeather;
    service.getWeatherAlongRoute(slices, departure).subscribe((r) => (result = r));
    return {
      request: http.expectOne((r) => r.url.startsWith('https://api.open-meteo.com/')),
      result: () => result,
    };
  }

  it('asks for all points at once and reads each at the time you pass it', () => {
    const { request, result } = load([slice(1, 0), slice(2, 2 * HOUR)]);
    expect(request.request.url).toContain('longitude=1.0000,2.0000');

    request.flush([location(10, 11, 12), location(20, 21, 22)]);

    expect(result().segments.map((s) => s.rainProbability)).toEqual([10, 22]);
    expect(result().segments.map((s) => s.temperature)).toEqual([0, 2]);
  });

  it('accepts the single object returned for one point', () => {
    const { request, result } = load([slice(1, 0)]);

    request.flush(location(30));

    expect(result().segments[0].rainProbability).toBe(30);
  });

  it('compares later departures, leaving them unknown past the end of the data', () => {
    const { request, result } = load([slice(1, 0)]);

    request.flush(location(80, 40, 5));

    const peaks = result().outlook.map((o) => o.peak);
    expect(peaks).toHaveLength(13);
    // Hour 3 is within an hour of the last reading; later ones are not
    expect(peaks.slice(0, 5)).toEqual([80, 40, 5, 5, null]);
  });

  it('marks a failed request as missing data, not dry weather', () => {
    const { request, result } = load([slice(1, 0)]);

    request.flush('slow down', { status: 429, statusText: 'Too Many Requests' });

    expect(result().segments[0]).toMatchObject({ rainProbability: null, failed: true });
    expect(result().outlook).toEqual([]);
  });
});
