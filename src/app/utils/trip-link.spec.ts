import { GeocodeSuggestion } from '../models/route.model';
import { MY_LOCATION_ID, buildTripLink, parseTripLink } from './trip-link';

const PAGE = 'https://example.test/RouteCast/';
const departure = new Date('2030-01-01T08:30:00Z');

const place = (id: string, place_name: string): GeocodeSuggestion => ({
  id,
  place_name,
  session: 'old-session',
  center: [-0.12, 51.5],
});

const read = (link: string) => parseTripLink(new URL(link).search);

describe('trip links', () => {
  it('brings back both places and the departure time', () => {
    const link = buildTripLink(PAGE, place('a/1=', 'Bath & Wells'), place('b', 'York'), departure);

    const trip = read(link)!;

    expect(trip.from).toMatchObject({ id: 'a/1=', place_name: 'Bath & Wells' });
    expect(trip.to).toMatchObject({ id: 'b', place_name: 'York' });
    expect(trip.departure).toEqual(departure);
  });

  it('leaves Mapbox coordinates out, with a new search session on arrival', () => {
    const link = buildTripLink(PAGE, place('a', 'Bath'), place('b', 'York'), departure);

    expect(link).not.toContain('51.5');
    expect(read(link)!.from.center).toBeUndefined();
    expect(read(link)!.from.session).not.toBe('old-session');
  });

  it('carries your own location as coordinates', () => {
    const me = place(MY_LOCATION_ID, 'My location');

    const trip = read(buildTripLink(PAGE, me, place('b', 'York'), departure))!;

    expect(trip.from).toMatchObject({ place_name: 'Shared location', center: [-0.12, 51.5] });
  });

  it('rejects incomplete or unusable links', () => {
    const bad = [
      '',
      '?from=a&fromName=Bath',
      '?from=a&to=b&toName=York',
      '?from=..&fromName=x&to=b&toName=York',
      `?from=${MY_LOCATION_ID}&fromAt=200,95&to=b&toName=York`,
      `?from=${MY_LOCATION_ID}&fromAt=abc&to=b&toName=York`,
    ];

    bad.forEach((query) => expect(parseTripLink(query), query).toBeNull());
  });

  it('keeps the places when the time is unreadable', () => {
    const trip = parseTripLink('?from=a&fromName=Bath&to=b&toName=York&at=tomorrow');

    expect(trip).toMatchObject({ departure: null });
  });
});
