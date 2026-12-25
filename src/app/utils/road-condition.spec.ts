import { conditionFor } from './precipitation';
import { roadHazard, tripLevel, worstRoad } from './road-condition';

const reading = (
  groundTemp: number | null,
  recentPrecipitation = 0,
  snowDepth: number | null = 0,
) => roadHazard({ groundTemp, recentPrecipitation, snowDepth });

describe('roadHazard', () => {
  it('warns of ice only when the ground is freezing after something fell', () => {
    expect(reading(0, 0.5)).toBe('ice');
    expect(reading(1, 0.5)).toBeNull();
    expect(reading(-5, 0)).toBeNull();
    expect(reading(null, 3)).toBeNull();
  });

  it('notices lying snow on a dry day, with ice taking precedence', () => {
    expect(reading(2, 0, 0.05)).toBe('snow');
    expect(reading(2, 0, 0.001)).toBeNull();
    expect(reading(5, 0, 0.05)).toBeNull();
    expect(reading(-2, 1, 0.05)).toBe('ice');
  });
});

describe('worstRoad', () => {
  it('puts ice above lying snow', () => {
    expect(worstRoad([null, 'snow', 'ice', 'snow'])).toBe('ice');
    expect(worstRoad([null, null])).toBeNull();
  });
});

describe('tripLevel', () => {
  const trip = (code: number | null, road: 'snow' | 'ice' | null = null) =>
    tripLevel({ worst: conditionFor(code, 80), road });

  it('ranks possible ice above ordinary rain and falling snow', () => {
    expect(trip(null, 'ice')).toBeGreaterThan(trip(63));
    expect(trip(null, 'ice')).toBeGreaterThan(trip(73));
    expect(trip(95)).toBeGreaterThan(trip(null, 'ice'));
  });

  it('counts the second hazard when the worse one is the same', () => {
    expect(trip(65, 'ice')).toBeGreaterThan(trip(65));
    expect(trip(53, 'ice')).toBeGreaterThan(trip(null, 'ice'));
  });
});
