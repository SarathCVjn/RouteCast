export interface Condition {
  label: string;
  /** Higher matters more to a driver. */
  severity: number;
}

/** WMO weather codes that mean something is falling. */
const CODES: [codes: number[], label: string, severity: number][] = [
  [[51, 53, 55], 'Drizzle', 1],
  [[61, 80], 'Light rain', 2],
  [[71, 77, 85], 'Light snow', 3],
  [[63, 81], 'Rain', 4],
  [[73], 'Snow', 5],
  [[65, 82], 'Heavy rain', 6],
  [[75, 86], 'Heavy snow', 7],
  [[56, 57], 'Freezing drizzle', 8],
  [[66, 67], 'Freezing rain', 9],
  [[95, 96, 97, 99], 'Thunderstorm', 10],
];

/** Heavy rain and worse is worth mentioning however unlikely. */
const ALWAYS_SHOW = 6;
/** Lighter conditions are left out while the chance stays in the lowest rain band. */
const DRY_LIMIT = 20;

export function conditionFor(code: number | null, probability: number | null): Condition | null {
  if (code === null || probability === null) return null;
  const match = CODES.find(([codes]) => codes.includes(code));
  if (!match) return null;
  const [, label, severity] = match;
  return severity >= ALWAYS_SHOW || probability > DRY_LIMIT ? { label, severity } : null;
}

/** Groups severities by what they mean for a drive: 0 none, 1 light, 2 moderate, 3 heavy, 4 dangerous. */
export function hazardLevel(condition: Condition | null): number {
  if (!condition) return 0;
  if (condition.severity >= 8) return 4;
  if (condition.severity >= ALWAYS_SHOW) return 3;
  return condition.severity >= 3 ? 2 : 1;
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
