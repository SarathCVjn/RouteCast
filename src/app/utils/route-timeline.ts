import { MapboxStep } from '../models/route.model';

type Coord = [number, number];

export interface RouteSlice {
  line: Coord[];
  /** Where the forecast is taken: halfway, or the nearer mouth if that is inside a tunnel. */
  midpoint: Coord;
  /** Seconds of driving from departure. */
  startSec: number;
  midSec: number;
}

interface TimedPoint {
  coord: Coord;
  sec: number;
  /** The road from this point to the next is in a tunnel. */
  tunnel: boolean;
}

const sameCoord = (a: Coord, b: Coord) => a[0] === b[0] && a[1] === b[1];

/** For each vertex of a step, whether the road leaving it is in a tunnel. */
function tunnelFlags({ geometry, intersections = [] }: MapboxStep): boolean[] {
  let next = 0;
  let inTunnel = false;
  return geometry.coordinates.map((coord) => {
    // Intersections are listed in driving order and sit on vertices of the step
    while (next < intersections.length && sameCoord(intersections[next].location, coord)) {
      inTunnel = intersections[next++].classes?.includes('tunnel') ?? false;
    }
    return inTunnel;
  });
}

/** Spreads each step's duration over its vertices in proportion to distance. */
function timedPoints(steps: MapboxStep[]): TimedPoint[] {
  const points: TimedPoint[] = [];
  let elapsed = 0;
  for (const step of steps) {
    const coords = step.geometry.coordinates;
    const lengths = [0];
    for (let i = 1; i < coords.length; i++) {
      const [lon1, lat1] = coords[i - 1];
      const [lon2, lat2] = coords[i];
      const x = (lon2 - lon1) * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
      lengths.push(lengths[i - 1] + Math.hypot(x, lat2 - lat1));
    }
    const total = lengths[lengths.length - 1];
    const tunnel = tunnelFlags(step);
    coords.forEach((coord, i) => {
      const sec = elapsed + (total ? (step.duration * lengths[i]) / total : 0);
      // The last vertex starts no road of its own; the next step says what follows
      const flag = i === coords.length - 1 && i > 0 ? tunnel[i - 1] : tunnel[i];
      points.push({ coord, sec, tunnel: flag });
    });
    elapsed += step.duration;
  }
  return points;
}

function pointAt(points: TimedPoint[], sec: number): Coord {
  const i = points.findIndex((p) => p.sec >= sec);
  if (i === -1) return points[points.length - 1].coord;
  if (i === 0) return points[0].coord;
  const a = points[i - 1];
  const b = points[i];
  const f = (sec - a.sec) / (b.sec - a.sec);
  return [a.coord[0] + (b.coord[0] - a.coord[0]) * f, a.coord[1] + (b.coord[1] - a.coord[1]) * f];
}

/**
 * Where to ask for the weather at a time on the route. Forecasts are for the open ground, which
 * above a tunnel can be a mountain top, so a time spent in one is read at its nearer mouth.
 */
function forecastPoint(points: TimedPoint[], sec: number): Coord {
  let from = points.length - 1;
  while (from > 0 && points[from].sec > sec) from--;
  if (!points[from].tunnel) return pointAt(points, sec);

  let to = from;
  while (from > 0 && points[from - 1].tunnel) from--;
  while (to < points.length - 1 && points[to].tunnel) to++;
  const nearer = sec - points[from].sec <= points[to].sec - sec ? from : to;
  return points[nearer].coord;
}

const SECONDS_PER_SLICE = 600;
const MIN_SLICES = 8;
/** Each slice is a location to Open-Meteo, whose free tier limits how many it takes a minute. */
const MAX_SLICES = 48;

/**
 * Cuts a route into slices of equal driving time: one per 10 minutes for trips up to 8 hours,
 * so a short climb over a pass is not stepped over.
 */
export function sliceRoute(steps: MapboxStep[]): RouteSlice[] {
  const points = timedPoints(steps);
  if (points.length === 0) return [];
  const duration = points[points.length - 1].sec;
  const count = Math.min(MAX_SLICES, Math.max(MIN_SLICES, Math.ceil(duration / SECONDS_PER_SLICE)));
  const size = duration / count;

  return Array.from({ length: count }, (_, i) => {
    const startSec = i * size;
    const endSec = i === count - 1 ? duration : (i + 1) * size;
    const midSec = (startSec + endSec) / 2;
    return {
      line: [
        pointAt(points, startSec),
        ...points.filter((p) => p.sec > startSec && p.sec < endSec).map((p) => p.coord),
        pointAt(points, endSec),
      ],
      midpoint: forecastPoint(points, midSec),
      startSec,
      midSec,
    };
  });
}
