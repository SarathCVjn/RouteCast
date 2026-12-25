import { environment } from '../../environments/environment';
import { mapboxToken } from './mapbox-token';

describe('mapboxToken', () => {
  it('uses a saved token on a developer machine', () => {
    expect(mapboxToken('localhost', () => 'mine')).toBe('mine');
  });

  it('falls back to the committed token when none is saved', () => {
    expect(mapboxToken('localhost', () => null)).toBe(environment.mapboxToken);
  });

  it('copes with storage that cannot be read', () => {
    vi.stubGlobal('localStorage', undefined);

    expect(mapboxToken('localhost')).toBe(environment.mapboxToken);

    vi.unstubAllGlobals();
  });

  it('ignores anything saved on the live site', () => {
    expect(mapboxToken('sarathcvjn.github.io', () => 'mine')).toBe(environment.mapboxToken);
  });
});
