import { GeocodeSuggestion } from '../models/route.model';
import { newSessionId } from './place-search';

export const MY_LOCATION_ID = 'my-location';

export interface SharedTrip {
  from: GeocodeSuggestion;
  to: GeocodeSuggestion;
  departure: Date | null;
}

/**
 * A link holds Mapbox place ids, not Mapbox coordinates: the recipient looks them up again.
 * Your own location has no id, so it is written as coordinates.
 */
export function buildTripLink(
  pageUrl: string,
  from: GeocodeSuggestion,
  to: GeocodeSuggestion,
  departure: Date,
): string {
  const params = new URLSearchParams();
  for (const [key, place] of [['from', from], ['to', to]] as const) {
    params.set(key, place.id);
    if (place.id === MY_LOCATION_ID) {
      params.set(`${key}At`, place.center!.map((n) => n.toFixed(5)).join(','));
    } else {
      params.set(`${key}Name`, place.place_name);
    }
  }
  params.set('at', departure.toISOString());
  return `${pageUrl}?${params}`;
}

/** Returns null unless the query string describes both ends of a trip. */
export function parseTripLink(query: string): SharedTrip | null {
  const params = new URLSearchParams(query);
  const from = readPlace(params, 'from');
  const to = readPlace(params, 'to');
  if (!from || !to) return null;

  const at = new Date(params.get('at') ?? '');
  return { from, to, departure: Number.isNaN(at.getTime()) ? null : at };
}

/** Anyone can edit a link, so nothing is taken from it unchecked. */
function readPlace(params: URLSearchParams, key: 'from' | 'to'): GeocodeSuggestion | null {
  const id = params.get(key);
  if (!id || id.length > 300) return null;

  if (id === MY_LOCATION_ID) {
    const center = (params.get(`${key}At`) ?? '').split(',').map(Number);
    const [lon, lat] = center;
    if (center.length !== 2 || !(Math.abs(lon) <= 180) || !(Math.abs(lat) <= 90)) return null;
    return { id, place_name: 'Shared location', session: '', center: [lon, lat] };
  }

  // Ids become part of a request path, where dots alone would change which path that is
  if (/^\.+$/.test(id)) return null;
  const name = params.get(`${key}Name`)?.slice(0, 200);
  return name ? { id, place_name: name, session: newSessionId() } : null;
}
