import { MapboxStep } from '../models/route.model';

type Coord = [number, number];

export interface RouteSlice {
  line: Coord[];
  midpoint: Coord;
  /** Seconds of driving from departure. */
  startSec: number;
  midSec: number;
}

interface TimedPoint {
  coord: Coord;
  sec: number;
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
    coords.forEach((coord, i) => {
      points.push({ coord, sec: elapsed + (total ? (step.duration * lengths[i]) / total : 0) });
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

/** Cuts a route into slices of equal driving time, roughly one per 15 minutes. */
export function sliceRoute(steps: MapboxStep[]): RouteSlice[] {
  const points = timedPoints(steps);
  if (points.length === 0) return [];
  const duration = points[points.length - 1].sec;
  const count = Math.min(24, Math.max(8, Math.ceil(duration / 900)));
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
      midpoint: pointAt(points, midSec),
      startSec,
      midSec,
    };
  });
}
