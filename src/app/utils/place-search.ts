import { GeocodeSuggestion } from '../models/route.model';

/** The parts of a Mapbox Search Box suggestion that are read here. */
export interface SearchBoxSuggestion {
  mapbox_id: string;
  feature_type: string;
  name: string;
  full_address?: string;
  place_formatted?: string;
}

/**
 * Towns and cities matching the query go first: Mapbox favours nearby businesses, which can
 * push the city someone is typing below several shops named after it.
 */
export function toSuggestions(
  results: SearchBoxSuggestion[],
  query: string,
  session: string,
): GeocodeSuggestion[] {
  const typed = query.trim().toLowerCase();
  const isMatchingPlace = (r: SearchBoxSuggestion) =>
    r.feature_type === 'place' && r.name.toLowerCase().startsWith(typed);

  return [...results]
    .sort((a, b) => Number(isMatchingPlace(b)) - Number(isMatchingPlace(a)))
    .map((r) => {
      const address = r.full_address || r.place_formatted || '';
      // "Brighton and Hove" does not already contain the name "Brighton"; "Brighton, …" does
      const named = address === r.name || address.startsWith(`${r.name},`);
      return {
        id: r.mapbox_id,
        place_name: !address ? r.name : named ? address : `${r.name}, ${address}`,
        session,
      };
    });
}

/** Search Box groups the requests made while finding one place under a session token. */
export function newSessionId(): string {
  // Not crypto.randomUUID, which is missing on plain http, such as a phone on the local network
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}
