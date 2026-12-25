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

  it('still finds the town when its region or country is typed too', () => {
    const results = [
      result('Geneva Business Centre', 'poi', 'Geneva, Switzerland'),
      result('Geneva', 'place', 'Geneva, Illinois, United States'),
      result('Geneva', 'place', 'Geneva, Switzerland'),
    ];

    const [first] = toSuggestions(results, 'geneva, switz', 's');

    expect(first.place_name).toBe('Geneva, Switzerland');
  });

  it('does not move a town up for words it does not have', () => {
    const results = [
      result('York Road Garage', 'poi', 'Leeds, England'),
      result('York', 'place', 'York, England'),
    ];

    expect(toSuggestions(results, 'york road', 's')[0].id).toBe('York Road Garage');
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
      'Museum, High Street, Leeds',
      '1 High Street, Leeds',
      'Nowhere',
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
