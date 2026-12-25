import { MapboxStep } from '../models/route.model';
import { sliceRoute } from './route-timeline';

/** A step heading due east along the equator, so distance is proportional to longitude. */
function step(duration: number, ...longitudes: number[]): MapboxStep {
  return {
    duration,
    distance: 0,
    geometry: { type: 'LineString', coordinates: longitudes.map((lon) => [lon, 0]) },
  };
}

describe('sliceRoute', () => {
  it('returns nothing for a route without steps', () => {
    expect(sliceRoute([])).toEqual([]);
  });

  it('uses a slice per 10 minutes, at least 8 and at most 48', () => {
    expect(sliceRoute([step(600, 0, 1)])).toHaveLength(8);
    expect(sliceRoute([step(3 * 3600, 0, 1)])).toHaveLength(18);
    expect(sliceRoute([step(20 * 3600, 0, 1)])).toHaveLength(48);
  });

  it('takes the weather for a stretch in a tunnel at its nearer mouth', () => {
    // Longitude 1 to 7 is one tunnel, running across a step boundary
    const enter: MapboxStep = {
      ...step(4000, 0, 1, 4),
      intersections: [{ location: [0, 0] }, { location: [1, 0], classes: ['tunnel'] }],
    };
    const leave: MapboxStep = {
      ...step(4000, 4, 7, 8),
      intersections: [{ location: [4, 0], classes: ['tunnel'] }, { location: [7, 0] }],
    };

    const slices = sliceRoute([enter, leave]);
    const sampled = slices.map((s) => s.midpoint[0]);

    // 14 slices of equal time over 8 degrees: the middle ones are underground
    expect(sampled.filter((lon) => lon > 1 && lon < 7)).toEqual([]);
    expect(sampled).toContain(1);
    expect(sampled).toContain(7);
    expect(sampled[0]).toBeCloseTo(8 / 28);
    // The line drawn on the map still follows the road through it
    expect(slices.flatMap((s) => s.line).some(([lon]) => lon > 3 && lon < 5)).toBe(true);
  });

  it('spaces slices by driving time, not by step', () => {
    // A slow short step followed by one long motorway step
    const slices = sliceRoute([step(2400, 0, 1), step(2400, 1, 11)]);

    expect(slices.map((s) => s.startSec)).toEqual([0, 600, 1200, 1800, 2400, 3000, 3600, 4200]);
    expect(slices[0].midpoint[0]).toBeCloseTo(0.125);
    expect(slices[4].midpoint[0]).toBeCloseTo(2.25);
    expect(slices[7].midpoint[0]).toBeCloseTo(9.75);
  });

  it('joins the slices into one unbroken line', () => {
    const slices = sliceRoute([step(3600, 0, 1, 3), step(3600, 3, 4)]);

    expect(slices[0].line[0]).toEqual([0, 0]);
    expect(slices.at(-1)!.line.at(-1)).toEqual([4, 0]);
    slices.slice(1).forEach((slice, i) => expect(slice.line[0]).toEqual(slices[i].line.at(-1)));
  });
});
