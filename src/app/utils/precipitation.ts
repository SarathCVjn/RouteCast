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
