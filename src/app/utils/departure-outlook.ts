export interface DepartureOption {
  departure: Date;
  /** Highest chance of rain met on the way; null if any stretch has no forecast. */
  peak: number | null;
}

export interface DepartureAdvice {
  /** A clearly drier departure than the searched one, if any. */
  better: DepartureOption | null;
  /** Even the wettest departure stays in the lowest rain band. */
  alwaysDry: boolean;
}

/** Differences smaller than these are within forecast noise. */
const WORTH_WAITING = 10;
const AS_GOOD_AS_BEST = 5;

/** `options[0]` is the searched departure. Returns null when it has no complete forecast. */
export function departureAdvice(
  options: DepartureOption[],
  dryLimit: number,
): DepartureAdvice | null {
  const current = options[0]?.peak;
  if (current === undefined || current === null) return null;

  const known = options.filter((o): o is DepartureOption & { peak: number } => o.peak !== null);
  const lowest = Math.min(...known.map((o) => o.peak));
  // The earliest departure that is about as dry as the driest one
  const best = known.find((o) => o.peak <= lowest + AS_GOOD_AS_BEST)!;

  return {
    better: current - best.peak >= WORTH_WAITING ? best : null,
    alwaysDry: known.every((o) => o.peak <= dryLimit),
  };
}
