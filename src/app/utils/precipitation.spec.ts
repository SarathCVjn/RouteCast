import { conditionFor } from './precipitation';

describe('conditionFor', () => {
  it('names the type and intensity', () => {
    const labels = [51, 61, 63, 82, 71, 66, 95].map((code) => conditionFor(code, 80)?.label);

    expect(labels).toEqual([
      'Drizzle', 'Light rain', 'Rain', 'Heavy rain', 'Light snow', 'Freezing rain', 'Thunderstorm',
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
