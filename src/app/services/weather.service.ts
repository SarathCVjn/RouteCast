import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { rainColor } from '../models/rain-scale';
import { WeatherSegment } from '../models/route.model';
import { RouteSlice } from '../utils/route-timeline';

/** Days of hourly data requested. One more than the date picker offers, as a time zone margin. */
const FORECAST_DAYS = 8;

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

    const requests = slices.map((slice) =>
      this.getWeatherAtPoint(
        slice.midpoint[1],
        slice.midpoint[0],
        new Date(departure.getTime() + slice.midSec * 1000),
      ),
    );

    return forkJoin(requests).pipe(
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

  private getWeatherAtPoint(lat: number, lon: number, targetTime: Date): Observable<Forecast> {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=precipitation_probability,temperature_2m&timeformat=unixtime&forecast_days=${FORECAST_DAYS}`;

    return this.http.get<any>(url).pipe(
      map((response) => {
        const times: number[] = response.hourly.time; // Unix seconds
        const probs: (number | null)[] = response.hourly.precipitation_probability;
        const temps: (number | null)[] = response.hourly.temperature_2m;
        const targetMs = targetTime.getTime();

        let closestIndex = 0;
        let minDiff = Infinity;
        times.forEach((t, i) => {
          const diff = Math.abs(t * 1000 - targetMs);
          if (diff < minDiff) {
            minDiff = diff;
            closestIndex = i;
          }
        });

        // Outside the forecast range: don't substitute the first or last hour
        if (minDiff > 60 * 60 * 1000) return NO_FORECAST;

        return {
          rain: probs[closestIndex] ?? null,
          temp: temps[closestIndex] ?? null,
        };
      }),
      catchError(() => of({ ...NO_FORECAST, failed: true }))
    );
  }
}
