import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { WeatherSegment } from '../models/route.model';

interface WaypointInput {
  coordinates: [number, number];
  arrivalTime: Date;
}

/** Days of hourly data requested. One more than the date picker offers, as a time zone margin. */
const FORECAST_DAYS = 8;
export const NO_DATA_COLOR = '#9E9E9E';

interface Forecast {
  rain: number | null;
  temp: number | null;
}

const NO_FORECAST: Forecast = { rain: null, temp: null };

@Injectable({ providedIn: 'root' })
export class WeatherService {
  private http = inject(HttpClient);

  getWeatherAlongRoute(waypoints: WaypointInput[]): Observable<WeatherSegment[]> {
    if (waypoints.length === 0) return of([]);

    const requests = waypoints.map((wp) =>
      this.getWeatherAtPoint(wp.coordinates[1], wp.coordinates[0], wp.arrivalTime)
    );

    return forkJoin(requests).pipe(
      map((results) =>
        waypoints.map((wp, i) => ({
          coordinates: wp.coordinates,
          rainProbability: results[i].rain,
          temperature: results[i].temp,
          color: this.getRainColor(results[i].rain),
        }))
      )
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
      catchError(() => of(NO_FORECAST))
    );
  }

  getRainColor(probability: number | null): string {
    if (probability === null) return NO_DATA_COLOR;
    if (probability <= 10) return '#4CAF50'; // green
    if (probability <= 25) return '#8BC34A'; // light green
    if (probability <= 45) return '#FFC107'; // amber
    if (probability <= 65) return '#FF9800'; // orange
    if (probability <= 80) return '#F44336'; // red
    return '#1565C0';                        // heavy rain blue
  }
}
