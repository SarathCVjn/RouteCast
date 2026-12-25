import {
  amountText,
  conditionFor,
  hazardLevel,
  precipitationNoun,
  worstLikely,
} from './precipitation';

describe('conditionFor', () => {
  it('names the type and intensity', () => {
    const labels = [51, 61, 63, 82, 71, 66, 95].map((code) => conditionFor(code, 80)?.label);

    expect(labels).toEqual([
      'Drizzle',
      'Light rain',
      'Rain',
      'Heavy rain',
      'Light snow',
      'Freezing rain',
      'Thunderstorm',
    ]);
  });

  it('ranks heavy rain above drizzle at the same chance', () => {
    expect(conditionFor(65, 80)!.severity).toBeGreaterThan(conditionFor(53, 80)!.severity);
  });

  it('leaves out light conditions that are unlikely, but not dangerous ones', () => {
    expect(conditionFor(61, 20)).toBeNull();
    expect(conditionFor(95, 10)?.label).toBe('Thunderstorm');
  });

  it('says nothing for dry codes or missing data', () => {
    expect(conditionFor(3, 90)).toBeNull();
    expect(conditionFor(null, 90)).toBeNull();
    expect(conditionFor(61, null)).toBeNull();
  });
});

describe('hazardLevel', () => {
  it('groups conditions from none to dangerous', () => {
    const levels = [3, 53, 63, 71, 65, 95].map((code) => hazardLevel(conditionFor(code, 80)));

    expect(levels).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('ranks any snow above ordinary rain but light snow below heavy rain', () => {
    const level = (code: number) => hazardLevel(conditionFor(code, 80));

    expect(level(71)).toBeGreaterThan(level(63));
    expect(level(71)).toBeLessThan(level(65));
    expect(conditionFor(71, 80)!.severity).toBeGreaterThan(conditionFor(63, 80)!.severity);
  });
});

describe('worstLikely', () => {
  it('ignores a serious condition that is very unlikely', () => {
    const points = [
      { code: 95, rain: 10 },
      { code: 53, rain: 80 },
    ];

    expect(worstLikely(points)?.label).toBe('Drizzle');
  });
});

describe('precipitationNoun', () => {
  const point = (code: number, temperature = 8, snowfall = 0, precipitation = 1, chance = 80) => ({
    condition: conditionFor(code, chance),
    rainProbability: chance,
    precipitation,
    snowfall,
    temperature,
  });

  it('names what is expected to fall', () => {
    expect(precipitationNoun([point(63)])).toBe('rain');
    expect(precipitationNoun([point(73, -2, 1)])).toBe('snow');
    expect(precipitationNoun([point(63), point(73, 0, 1)])).toBe('rain or snow');
  });

  it('does not promise rain near freezing', () => {
    expect(precipitationNoun([point(3, -3, 0, 0)])).toBe('rain or snow');
    expect(precipitationNoun([point(3, 8, 0, 0)])).toBe('rain');
    // Freezing but dry on one stretch, rain on another
    expect(precipitationNoun([point(3, -3, 0, 0, 5), point(63)])).toBe('rain');
  });
});

describe('amountText', () => {
  it('gives snow as depth and rain as water', () => {
    expect(amountText(true, 1, 0.7)).toBe('0.7 cm/h');
    expect(amountText(false, 2.45, 0)).toBe('2.5 mm/h');
  });

  it('is empty for a negligible or missing amount', () => {
    expect(amountText(true, 1, 0)).toBe('');
    expect(amountText(false, null, null)).toBe('');
  });
});
