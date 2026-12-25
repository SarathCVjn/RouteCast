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

  it('uses at least 8 and at most 24 slices', () => {
    expect(sliceRoute([step(600, 0, 1)])).toHaveLength(8);
    expect(sliceRoute([step(3 * 3600, 0, 1)])).toHaveLength(12);
    expect(sliceRoute([step(20 * 3600, 0, 1)])).toHaveLength(24);
  });

  it('spaces slices by driving time, not by step', () => {
    // A slow short step followed by one long motorway step
    const slices = sliceRoute([step(3600, 0, 1), step(3600, 1, 11)]);

    expect(slices.map((s) => s.startSec)).toEqual([0, 900, 1800, 2700, 3600, 4500, 5400, 6300]);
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
