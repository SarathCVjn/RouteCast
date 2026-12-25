import { Condition, hazardLevel } from './precipitation';

/** What may already be on the road, whatever is or is not falling. */
export type RoadHazard = 'snow' | 'ice';

export const ROAD_LABELS: Record<RoadHazard, string> = {
  snow: 'Snow may be lying',
  ice: 'Ice possible',
};

/** Lying snow ranks with falling snow, possible ice with heavy rain or snow. */
const LEVELS: Record<RoadHazard, number> = { snow: 3, ice: 4 };

/** The same hazards, worded to follow "avoids". */
export const AVOID_LABELS: Record<RoadHazard, string> = {
  snow: 'possible lying snow',
  ice: 'possible ice',
};

const LYING_SNOW = 0.01; // metres
/** Snow forecast beside ground warmer than this is unlikely to be on the road. */
const TOO_WARM_TO_LIE = 3; // °C
const WET = 0.1; // mm over the hours looked back on

/** How far back rain or snow can leave something to freeze. */
export const LOOK_BACK_HOURS = 12;

/**
 * A cautious estimate from forecast data, not a road report: it cannot know whether a road has
 * been ploughed or salted.
 */
export function roadHazard(reading: {
  snowDepth: number | null; // metres
  groundTemp: number | null; // °C
  recentPrecipitation: number; // mm in the last LOOK_BACK_HOURS
}): RoadHazard | null {
  const { snowDepth, groundTemp, recentPrecipitation } = reading;
  // Ice is the worse of the two, so it wins when both apply
  if (groundTemp !== null && groundTemp <= 0 && recentPrecipitation >= WET) return 'ice';
  if (snowDepth === null || snowDepth < LYING_SNOW) return null;
  return groundTemp === null || groundTemp <= TOO_WARM_TO_LIE ? 'snow' : null;
}

export function roadLevel(road: RoadHazard | null): number {
  return road ? LEVELS[road] : 0;
}

export function worstRoad(hazards: (RoadHazard | null)[]): RoadHazard | null {
  return hazards.reduce((worst, h) => (roadLevel(h) > roadLevel(worst) ? h : worst), null);
}

/**
 * One number for how serious a trip is, from what is falling and what is on the road. The more
 * serious of the two counts first; the rest only separates trips that are level on that.
 */
export function tripLevel(trip: { worst: Condition | null; road: RoadHazard | null }): number {
  const falling = hazardLevel(trip.worst);
  const road = roadLevel(trip.road);
  return Math.max(falling, road) * 100 + road * 10 + falling;
}
