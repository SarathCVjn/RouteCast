/** One ordered scale: the more likely the rain, the deeper the blue. */
export const RAIN_BANDS = [
  { max: 20, color: '#E3F2FD', label: '0–20%', verdict: 'Mostly dry' },
  { max: 45, color: '#90CAF9', label: '21–45%', verdict: 'Some chance of rain' },
  { max: 70, color: '#3D9BF0', label: '46–70%', verdict: 'Rain likely' },
  { max: 100, color: '#2155D9', label: '71%+', verdict: 'High chance of rain' },
] as const;

export const NO_DATA_COLOR = '#757575';

export function rainBand(probability: number) {
  return RAIN_BANDS.find((b) => probability <= b.max) ?? RAIN_BANDS[RAIN_BANDS.length - 1];
}

export function rainColor(probability: number | null): string {
  return probability === null ? NO_DATA_COLOR : rainBand(probability).color;
}
