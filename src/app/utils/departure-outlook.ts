import { Condition, hazardLevel } from './precipitation';
import { AVOID_LABELS, RoadHazard, roadLevel, tripLevel } from './road-condition';

export interface TripWeather {
  /** Highest chance of rain met on the way; null if any stretch has no forecast. */
  peak: number | null;
  /** Most serious condition likely enough to plan around. */
  worst: Condition | null;
  /** What may already be on the road. */
  road: RoadHazard | null;
}

export interface DepartureOption extends TripWeather {
  departure: Date;
}

export interface DepartureAdvice {
  /** A clearly better departure than the searched one, if any. */
  better: DepartureOption | null;
  /** What `better` gets you away from, if it is more than a higher chance. */
  avoids: string | null;
  /** Even the wettest departure stays in the lowest rain band. */
  alwaysDry: boolean;
}

/** Differences smaller than these are within forecast noise. */
const WORTH_WAITING = 10;
const AS_GOOD_AS_BEST = 5;

/** `options[0]` is the searched departure. Returns null when it has no complete forecast. */
export function departureAdvice(
  options: DepartureOption[],
  dryLimit: number,
): DepartureAdvice | null {
  const current = options[0];
  if (!current || current.peak === null) return null;

  const known = options.filter((o): o is DepartureOption & { peak: number } => o.peak !== null);
  // How serious the weather is comes first; chance only separates equally serious departures
  const mildest = Math.min(...known.map(tripLevel));
  const candidates = known.filter((o) => tripLevel(o) === mildest);
  const lowest = Math.min(...candidates.map((o) => o.peak));
  // The earliest departure that is about as dry as the driest one
  const best = candidates.find((o) => o.peak <= lowest + AS_GOOD_AS_BEST)!;

  const milder = mildest < tripLevel(current);
  return {
    better: milder || current.peak - best.peak >= WORTH_WAITING ? best : null,
    avoids: milder ? avoided(current, best) : null,
    alwaysDry: known.every((o) => o.peak <= dryLimit && o.worst === null && o.road === null),
  };
}

/** Names the hazard that leaving later gets you away from, taking the more serious one first. */
function avoided(current: TripWeather, better: TripWeather): string {
  const road =
    roadLevel(better.road) < roadLevel(current.road) ? AVOID_LABELS[current.road!] : null;
  const falling =
    hazardLevel(better.worst) < hazardLevel(current.worst)
      ? current.worst!.label.toLowerCase()
      : null;
  const roadFirst = roadLevel(current.road) >= hazardLevel(current.worst);
  return (roadFirst ? (road ?? falling) : (falling ?? road)) ?? '';
}

const CLEARLY_BETTER_ROUTE = 5;

/**
 * Which of several routes has clearly the best weather, ranked like departures: seriousness first,
 * then chance. Returns null if none stands out or any forecast is incomplete.
 */
export function bestWeatherIndex(routes: (TripWeather | undefined)[]): number | null {
  if (routes.length < 2 || routes.some((r) => !r || r.peak === null)) return null;

  const ranked = (routes as (TripWeather & { peak: number })[])
    .map((r, index) => ({ index, level: tripLevel(r), peak: r.peak }))
    .sort((a, b) => a.level - b.level || a.peak - b.peak);
  const [best, next] = ranked;

  const clear = best.level < next.level || next.peak - best.peak >= CLEARLY_BETTER_ROUTE;
  return clear ? best.index : null;
}
