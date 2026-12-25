import { departureAdvice } from './departure-outlook';

const options = (...peaks: (number | null)[]) =>
  peaks.map((peak, hour) => ({ departure: new Date(hour * 3_600_000), peak }));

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
});
