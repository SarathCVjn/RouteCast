export interface Condition {
  label: string;
  /** Higher matters more to a driver. */
  severity: number;
  snow: boolean;
}

/** WMO weather codes that mean something is falling. Any snow outranks light and moderate rain. */
const CODES: [codes: number[], label: string, severity: number][] = [
  [[51, 53, 55], 'Drizzle', 1],
  [[61, 80], 'Light rain', 2],
  [[63, 81], 'Rain', 3],
  [[71, 77, 85], 'Light snow', 4],
  [[73], 'Snow', 5],
  [[65, 82], 'Heavy rain', 6],
  [[75, 86], 'Heavy snow', 7],
  [[56, 57], 'Freezing drizzle', 8],
  [[66, 67], 'Freezing rain', 9],
  [[95, 96, 97, 99], 'Thunderstorm', 10],
];
const SNOW_CODES = [71, 73, 75, 77, 85, 86];

/** Heavy rain and worse is worth mentioning however unlikely. */
const ALWAYS_SHOW = 6;
/** Lighter conditions are left out while the chance stays in the lowest rain band. */
const DRY_LIMIT = 20;

export function conditionFor(code: number | null, probability: number | null): Condition | null {
  if (code === null || probability === null) return null;
  const match = CODES.find(([codes]) => codes.includes(code));
  if (!match) return null;
  const [, label, severity] = match;
  if (severity < ALWAYS_SHOW && probability <= DRY_LIMIT) return null;
  return { label, severity, snow: SNOW_CODES.includes(code) };
}

/**
 * Groups severities by what they mean for a drive:
 * 0 none, 1 light rain, 2 rain, 3 snow, 4 heavy rain or snow, 5 freezing or thunder.
 */
export function hazardLevel(condition: Condition | null): number {
  if (!condition) return 0;
  const { severity } = condition;
  if (severity >= 8) return 5;
  if (severity >= ALWAYS_SHOW) return 4;
  if (severity >= 4) return 3;
  return severity === 3 ? 2 : 1;
}

/** Below this the air is cold enough that "rain" may well be the wrong word. */
const NEAR_FREEZING = 1;

/** What to call whatever might fall on a trip. */
export function precipitationNoun(
  points: {
    condition: Condition | null;
    precipitation: number | null;
    snowfall: number | null;
    temperature: number | null;
    rainProbability: number | null;
  }[],
): 'rain' | 'snow' | 'rain or snow' {
  const snowing = points.map((p) => p.condition?.snow || (p.snowfall ?? 0) > 0);
  const raining = points.some(
    (p, i) => !snowing[i] && (p.condition !== null || (p.precipitation ?? 0) >= 0.1),
  );
  if (snowing.includes(true)) return raining ? 'rain or snow' : 'snow';
  // Cold only matters where something might actually fall
  const freezing = points.some(
    (p) =>
      p.temperature !== null &&
      p.temperature <= NEAR_FREEZING &&
      (p.rainProbability ?? 0) > DRY_LIMIT,
  );
  return freezing ? 'rain or snow' : 'rain';
}

/** Snow as depth of new snow, everything else as water. Empty when the amount is negligible. */
export function amountText(snow: boolean, mm: number | null, cm: number | null): string {
  const [amount, unit] = snow ? [cm, 'cm/h'] : [mm, 'mm/h'];
  return amount !== null && amount >= 0.1 ? `${amount.toFixed(1)} ${unit}` : '';
}

/** The most serious condition among points where it is likely enough to plan around. */
export function worstLikely(
  points: { code: number | null; rain: number | null }[],
): Condition | null {
  return points.reduce<Condition | null>((worst, { code, rain }) => {
    const condition = rain !== null && rain > DRY_LIMIT ? conditionFor(code, rain) : null;
    return condition && condition.severity > (worst?.severity ?? 0) ? condition : worst;
  }, null);
}
