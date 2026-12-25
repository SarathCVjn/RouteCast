import { SearchBoxSuggestion, newSessionId, toSuggestions } from './place-search';

const result = (
  name: string,
  feature_type: string,
  full_address?: string,
): SearchBoxSuggestion => ({ mapbox_id: name, feature_type, name, full_address });

describe('toSuggestions', () => {
  it('lists a matching town before businesses named after it', () => {
    const found = toSuggestions(
      [result('Brighton Cafe', 'poi'), result('Brighton', 'place')],
      'bright',
      's',
    );

    expect(found.map((s) => s.id)).toEqual(['Brighton', 'Brighton Cafe']);
  });

  it('keeps the order Mapbox gave otherwise', () => {
    const found = toSuggestions(
      [result('Gatwick Airport', 'poi'), result('Gatwick', 'address')],
      'gat',
      's',
    );

    expect(found.map((s) => s.id)).toEqual(['Gatwick Airport', 'Gatwick']);
  });

  it('builds one line of text without repeating the name', () => {
    const names = toSuggestions(
      [
        result('Museum', 'poi', 'High Street, Leeds'),
        result('1 High Street', 'address', '1 High Street, Leeds'),
        result('Nowhere', 'place'),
        result('Brighton', 'place', 'Brighton and Hove, England'),
      ],
      'x',
      's',
    ).map((s) => s.place_name);

    expect(names).toEqual([
      'Museum, High Street, Leeds', '1 High Street, Leeds', 'Nowhere',
      'Brighton, Brighton and Hove, England',
    ]);
  });
});

describe('newSessionId', () => {
  it('is a version 4 UUID', () => {
    expect(newSessionId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
