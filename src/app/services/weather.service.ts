import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { rainColor } from '../models/rain-scale';
import { WeatherSegment } from '../models/route.model';
import { RouteSlice } from '../utils/route-timeline';

/** Days of hourly data requested. One more than the date picker offers, as a time zone margin. */
const FORECAST_DAYS = 8;

/** The parts of an Open-Meteo location result that are read here. */
interface OpenMeteoLocation {
  hourly: {
    time: number[]; // Unix seconds
    precipitation_probability: (number | null)[];
    temperature_2m: (number | null)[];
  };
}

interface Forecast {
  rain: number | null;
  temp: number | null;
  failed?: boolean;
}

const NO_FORECAST: Forecast = { rain: null, temp: null };

@Injectable({ providedIn: 'root' })
export class WeatherService {
  private http = inject(HttpClient);

  getWeatherAlongRoute(slices: RouteSlice[], departure: Date): Observable<WeatherSegment[]> {
    if (slices.length === 0) return of([]);

    return this.getForecasts(slices, departure).pipe(
      map((results) =>
        slices.map((slice, i) => ({
          line: slice.line,
          coordinates: slice.midpoint,
          startSec: slice.startSec,
          rainProbability: results[i].rain,
          temperature: results[i].temp,
          failed: results[i].failed ?? false,
          color: rainColor(results[i].rain),
        })),
      ),
    );
  }

  /** One request for the whole route: Open-Meteo takes comma-separated coordinates. */
  private getForecasts(slices: RouteSlice[], departure: Date): Observable<Forecast[]> {
    const lats = slices.map((s) => s.midpoint[1].toFixed(4)).join(',');
    const lons = slices.map((s) => s.midpoint[0].toFixed(4)).join(',');
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&hourly=precipitation_probability,temperature_2m&timeformat=unixtime&forecast_days=${FORECAST_DAYS}`;

    // A single location comes back as an object, several as an array
    return this.http.get<OpenMeteoLocation | OpenMeteoLocation[]>(url).pipe(
      map((response) => {
        const locations = Array.isArray(response) ? response : [response];
        return slices.map((slice, i) =>
          this.forecastAt(locations[i], departure.getTime() + slice.midSec * 1000),
        );
      }),
      catchError(() => of(slices.map(() => ({ ...NO_FORECAST, failed: true })))),
    );
  }

  private forecastAt({ hourly }: OpenMeteoLocation, targetMs: number): Forecast {
    let closestIndex = 0;
    let minDiff = Infinity;
    hourly.time.forEach((t, i) => {
      const diff = Math.abs(t * 1000 - targetMs);
      if (diff < minDiff) {
        minDiff = diff;
        closestIndex = i;
      }
    });

    // Outside the forecast range: don't substitute the first or last hour
    if (minDiff > 60 * 60 * 1000) return NO_FORECAST;

    return {
      rain: hourly.precipitation_probability[closestIndex] ?? null,
      temp: hourly.temperature_2m[closestIndex] ?? null,
    };
  }
}
