import { NO_DATA_COLOR, RAIN_BANDS, rainColor } from './rain-scale';

describe('rainColor', () => {
  it('includes each upper limit in its band', () => {
    const [low, possible, likely, high] = RAIN_BANDS.map((b) => b.color);

    expect([0, 20, 21, 45, 46, 70, 71, 100].map(rainColor)).toEqual([
      low, low, possible, possible, likely, likely, high, high,
    ]);
  });

  it('never shows missing data as dry', () => {
    expect(rainColor(null)).toBe(NO_DATA_COLOR);
  });
});
