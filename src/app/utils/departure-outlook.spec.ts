import { bestWeatherIndex, departureAdvice } from './departure-outlook';
import { RoadHazard } from './road-condition';
import { Condition } from './precipitation';

const DRIZZLE = { label: 'Drizzle', severity: 1, snow: false };
const HEAVY_RAIN = { label: 'Heavy rain', severity: 6, snow: false };
const THUNDERSTORM = { label: 'Thunderstorm', severity: 10, snow: false };

const option = (
  peak: number | null,
  worst: Condition | null = null,
  hour = 0,
  road: RoadHazard | null = null,
) => ({
  road,
  departure: new Date(hour * 3_600_000),
  peak,
  worst,
});
const options = (...peaks: (number | null)[]) => peaks.map((peak, hour) => option(peak, null, hour));

describe('departureAdvice', () => {
  it('suggests the earliest departure that is about as dry as the driest', () => {
    const outlook = options(80, 70, 22, 20);

    expect(departureAdvice(outlook, 20)?.better).toBe(outlook[2]);
  });

  it('suggests a change only when it saves at least 10 points', () => {
    expect(departureAdvice(options(30, 21), 20)?.better).toBeNull();
    expect(departureAdvice(options(30, 20), 20)?.better).not.toBeNull();
  });

  it('reports a dry window only when every departure is dry', () => {
    expect(departureAdvice(options(5, 20), 20)?.alwaysDry).toBe(true);
    expect(departureAdvice(options(5, 21), 20)?.alwaysDry).toBe(false);
  });

  it('ignores departures without a forecast', () => {
    const outlook = options(60, null, 10);

    expect(departureAdvice(outlook, 20)?.better).toBe(outlook[2]);
  });

  it('gives no advice without a forecast for the searched departure', () => {
    expect(departureAdvice(options(null, 10), 20)).toBeNull();
    expect(departureAdvice([], 20)).toBeNull();
  });

  it('prefers milder weather even at a higher chance', () => {
    const outlook = [option(50, THUNDERSTORM), option(65, DRIZZLE, 1)];

    expect(departureAdvice(outlook, 20)).toMatchObject({ better: outlook[1], avoids: 'thunderstorm' });
  });

  it('never suggests a drier departure with more serious weather', () => {
    const outlook = [option(80, DRIZZLE), option(40, HEAVY_RAIN, 1)];

    expect(departureAdvice(outlook, 20)?.better).toBeNull();
  });

  it('uses chance to choose between equally serious departures', () => {
    const outlook = [option(90, HEAVY_RAIN), option(50, HEAVY_RAIN, 1)];

    expect(departureAdvice(outlook, 20)).toMatchObject({ better: outlook[1], avoids: null });
  });
});

describe('road hazards', () => {
  it('suggests waiting for possible ice to clear, on an otherwise dry trip', () => {
    const outlook = [option(0, null, 0, 'ice'), option(0, null, 1, 'ice'), option(0, null, 2)];

    expect(departureAdvice(outlook, 20)).toMatchObject({
      better: outlook[2],
      avoids: 'possible ice',
      alwaysDry: false,
    });
  });

  it('does not call it dry weather while snow may be lying', () => {
    const outlook = [option(0, null, 0, 'snow'), option(0, null, 1, 'snow')];

    expect(departureAdvice(outlook, 20)).toMatchObject({ better: null, alwaysDry: false });
  });
});

describe('bestWeatherIndex', () => {
  const route = (
    peak: number | null,
    worst: Condition | null = null,
    road: RoadHazard | null = null,
  ) => ({ peak, worst, road });

  it('prefers milder weather even at a higher chance', () => {
    expect(bestWeatherIndex([route(50, THUNDERSTORM), route(65, DRIZZLE)])).toBe(1);
  });

  it('separates equally serious routes by a clear difference in chance', () => {
    expect(bestWeatherIndex([route(40), route(35), route(60)])).toBe(1);
    expect(bestWeatherIndex([route(40), route(36)])).toBeNull();
  });

  it('picks nothing with one route or a missing forecast', () => {
    expect(bestWeatherIndex([route(10)])).toBeNull();
    expect(bestWeatherIndex([route(10), route(null)])).toBeNull();
    expect(bestWeatherIndex([route(10), undefined])).toBeNull();
  });

  it('prefers the route without possible ice', () => {
    expect(bestWeatherIndex([route(0, null, 'ice'), route(60, DRIZZLE)])).toBe(1);
  });
});
