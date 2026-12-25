import { environment } from '../../environments/environment';

/** Where a developer's own token is kept, set from the browser console. */
export const TOKEN_KEY = 'mapboxToken';

/** Storage can be missing or blocked, which must not stop the app from starting. */
function readSaved(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/**
 * The committed token is restricted to the live site. On a developer's machine, one saved in
 * the browser is used instead, so that it never has to be in the repository.
 */
export function mapboxToken(
  host = window.location.hostname,
  saved = readSaved,
): string {
  const local = host === 'localhost' || host === '127.0.0.1';
  return (local && saved()) || environment.mapboxToken;
}
