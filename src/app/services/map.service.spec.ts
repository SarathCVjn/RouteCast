import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GeocodeSuggestion } from '../models/route.model';
import { MapService } from './map.service';

const result = (mapbox_id: string, feature_type: string, name: string) => ({
  mapbox_id,
  feature_type,
  name,
  place_formatted: 'Switzerland',
});

describe('MapService.suggest', () => {
  let http: HttpTestingController;
  let found: GeocodeSuggestion[];

  const search = (query: string) =>
    TestBed.inject(MapService)
      .suggest(query, 'session')
      .subscribe((s) => (found = s));
  const request = () => http.expectOne((r) => r.url.endsWith('/suggest'));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks once when the town is already among the results', () => {
    search('geneva');

    request().flush({ suggestions: [result('town', 'place', 'Geneva')] });

    expect(found.map((s) => s.id)).toEqual(['town']);
  });

  it('asks for towns when businesses have crowded them out', () => {
    search('geneva switzerland');
    request().flush({ suggestions: [result('shop', 'poi', 'Geneva Makeup')] });

    const towns = request();
    expect(towns.request.params.get('types')).toBe('place');
    towns.flush({ suggestions: [result('town', 'place', 'Geneva')] });

    expect(found.map((s) => s.id)).toEqual(['town', 'shop']);
  });

  it('keeps the first results if the second request fails', () => {
    search('geneva switzerland');
    request().flush({ suggestions: [result('shop', 'poi', 'Geneva Makeup')] });

    request().flush('', { status: 429, statusText: 'Too Many Requests' });

    expect(found.map((s) => s.id)).toEqual(['shop']);
  });

  it('does not put a town above a landmark of the same name', () => {
    search('gatwick airport');
    request().flush({ suggestions: [result('airport', 'poi', 'London Gatwick Airport')] });

    request().flush({ suggestions: [result('locality', 'place', 'Gatwick Airport')] });

    expect(found.map((s) => s.id)).toEqual(['airport']);
  });
});
