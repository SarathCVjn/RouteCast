import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { rainColor } from '../models/rain-scale';
import { WeatherSegment } from '../models/route.model';
import { RouteSlice } from '../utils/route-timeline';
import { DepartureOption } from '../utils/departure-outlook';
import { conditionFor, worstLikely } from '../utils/precipitation';
import { LOOK_BACK_HOURS, RoadHazard, roadHazard, worstRoad } from '../utils/road-condition';

/** Days of hourly data requested. One more than the date picker offers, as a time zone margin. */
const FORECAST_DAYS = 8;
/** How far past the searched departure to compare. */
const OUTLOOK_HOURS = 12;
const HOUR_MS = 60 * 60 * 1000;

export interface RouteWeather {
  segments: WeatherSegment[];
  outlook: DepartureOption[];
}

/** The parts of an Open-Meteo location result that are read here. */
interface OpenMeteoLocation {
  hourly: {
    time: number[]; // Unix seconds
    precipitation_probability: (number | null)[];
    precipitation: (number | null)[]; // mm, including melted snow
    snowfall: (number | null)[]; // cm
    weather_code: (number | null)[];
    temperature_2m: (number | null)[];
    snow_depth: (number | null)[]; // metres
    soil_temperature_0cm: (number | null)[]; // °C at the ground surface
  };
}

interface Forecast {
  rain: number | null;
  temp: number | null;
  amount: number | null;
  snowfall: number | null;
  code: number | null;
  road: RoadHazard | null;
  failed?: boolean;
}

const NO_FORECAST: Forecast = {
  rain: null,
  temp: null,
  amount: null,
  snowfall: null,
  code: null,
  road: null,
};

@Injectable({ providedIn: 'root' })
export class WeatherService {
  private http = inject(HttpClient);

  /** One request for the whole route: Open-Meteo takes comma-separated coordinates. */
  getWeatherAlongRoute(slices: RouteSlice[], departure: Date): Observable<RouteWeather> {
    if (slices.length === 0) return of({ segments: [], outlook: [] });

    const lats = slices.map((s) => s.midpoint[1].toFixed(4)).join(',');
    const lons = slices.map((s) => s.midpoint[0].toFixed(4)).join(',');
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&hourly=precipitation_probability,precipitation,snowfall,weather_code,temperature_2m,snow_depth,soil_temperature_0cm&timeformat=unixtime&forecast_days=${FORECAST_DAYS}&past_days=1`;

    // A single location comes back as an object, several as an array
    return this.http.get<OpenMeteoLocation | OpenMeteoLocation[]>(url).pipe(
      map((response) => {
        const locations = Array.isArray(response) ? response : [response];
        const forecastsFor = (start: number) =>
          slices.map((slice, i) => this.forecastAt(locations[i], start + slice.midSec * 1000));

        return {
          segments: this.toSegments(slices, forecastsFor(departure.getTime())),
          // The hourly data is already here, so later departures cost no extra requests
          outlook: Array.from({ length: OUTLOOK_HOURS + 1 }, (_, hour) => {
            const start = departure.getTime() + hour * HOUR_MS;
            const results = forecastsFor(start);
            return {
              departure: new Date(start),
              peak: this.peakRain(results),
              worst: worstLikely(results),
              road: worstRoad(results.map((r) => r.road)),
            };
          }),
        };
      }),
      catchError(() => {
        const failed = slices.map(() => ({ ...NO_FORECAST, failed: true }));
        return of({ segments: this.toSegments(slices, failed), outlook: [] });
      }),
    );
  }

  private toSegments(slices: RouteSlice[], results: Forecast[]): WeatherSegment[] {
    return slices.map((slice, i) => ({
      line: slice.line,
      coordinates: slice.midpoint,
      startSec: slice.startSec,
      rainProbability: results[i].rain,
      temperature: results[i].temp,
      precipitation: results[i].amount,
      snowfall: results[i].snowfall,
      condition: conditionFor(results[i].code, results[i].rain),
      road: results[i].road,
      failed: results[i].failed ?? false,
      color: rainColor(results[i].rain),
    }));
  }

  private peakRain(results: Forecast[]): number | null {
    if (results.some((r) => r.rain === null)) return null;
    return Math.max(...results.map((r) => r.rain!));
  }

  private forecastAt({ hourly }: OpenMeteoLocation, targetMs: number): Forecast {
    // Rain values describe the hour *before* their timestamp, so take the first one not yet passed
    const covering = hourly.time.findIndex((t) => t * 1000 >= targetMs);
    // Outside the forecast range: don't substitute the first or last hour
    if (covering === -1 || hourly.time[covering] * 1000 - targetMs >= HOUR_MS) return NO_FORECAST;

    // Temperature is an instant reading, so the nearest timestamp is the right one
    const previous = hourly.time[covering - 1];
    const nearest =
      previous !== undefined && targetMs - previous * 1000 < hourly.time[covering] * 1000 - targetMs
        ? covering - 1
        : covering;

    const temp = hourly.temperature_2m[nearest] ?? null;
    const recent = hourly.precipitation.slice(
      Math.max(0, covering - LOOK_BACK_HOURS + 1),
      covering + 1,
    );

    return {
      road: roadHazard({
        snowDepth: hourly.snow_depth[nearest] ?? null,
        // Not every model has a ground temperature; air temperature is the next best guide
        groundTemp: hourly.soil_temperature_0cm[nearest] ?? temp,
        recentPrecipitation: recent.reduce<number>((sum, mm) => sum + (mm ?? 0), 0),
      }),
      rain: hourly.precipitation_probability[covering] ?? null,
      amount: hourly.precipitation[covering] ?? null,
      snowfall: hourly.snowfall[covering] ?? null,
      code: hourly.weather_code[covering] ?? null,
      temp,
    };
  }
}
