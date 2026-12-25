import type { DepartureOption } from '../utils/departure-outlook';
import type { Condition } from '../utils/precipitation';
import type { RoadHazard } from '../utils/road-condition';

export interface GeocodeSuggestion {
  id: string;
  place_name: string;
  /** Search session the suggestion came from, needed to look up its position. */
  session: string;
  /** [longitude, latitude]; only known up front for your own location. */
  center?: [number, number];
}

export interface WeatherSegment {
  line: [number, number][];
  coordinates: [number, number]; // where the forecast is taken
  startSec: number; // driving time from departure to the start of this slice
  rainProbability: number | null; // null when no forecast is available
  temperature: number | null; // °C at the time you pass
  precipitation: number | null; // mm in the hour you pass, including melted snow
  snowfall: number | null; // cm of new snow in that hour
  condition: Condition | null; // null when nothing worth naming is expected
  road: RoadHazard | null; // what may already be on the road as you pass
  failed: boolean; // the forecast request itself failed
  color: string;
}

export interface MapboxStep {
  duration: number;
  distance: number;
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
  /** Points along the step; `tunnel` in `classes` means the road from there on is in one. */
  intersections?: { location: [number, number]; classes?: string[] }[];
}

/** Raw route from Mapbox — no weather data yet */
export interface RawRoute {
  index: number;
  distance: number; // metres
  duration: number; // seconds
  steps: MapboxStep[];
}

/** Route with weather loaded — ready to render */
export interface RouteOption extends RawRoute {
  weatherSegments: WeatherSegment[];
  peakRain: number | null;
  /** When you pass the wettest point. */
  peakTime: Date | null;
  /** The stretch with the most serious rain or snow, if any. */
  worst: WeatherSegment | null;
  /** The worst that may be on the road along the way. */
  road: RoadHazard | null;
  /** When you first reach it. */
  roadTime: Date | null;
  /** The same route leaving on the hour steps after the searched time. */
  outlook: DepartureOption[];
}
