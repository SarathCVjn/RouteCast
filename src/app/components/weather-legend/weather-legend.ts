import { Component } from '@angular/core';
import { NO_DATA_COLOR, RAIN_BANDS } from '../../models/rain-scale';

@Component({
  selector: 'app-weather-legend',
  templateUrl: './weather-legend.html',
  styleUrl: './weather-legend.scss',
})
export class WeatherLegendComponent {
  readonly items = [...RAIN_BANDS, { color: NO_DATA_COLOR, label: 'No data' }];
}
