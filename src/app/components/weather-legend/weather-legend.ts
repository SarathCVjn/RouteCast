import { Component } from '@angular/core';

@Component({
  selector: 'app-weather-legend',
  templateUrl: './weather-legend.html',
  styleUrl: './weather-legend.scss',
})
export class WeatherLegendComponent {
  readonly items = [
    { color: '#4CAF50', label: '0–10%' },
    { color: '#8BC34A', label: '10–25%' },
    { color: '#FFC107', label: '25–45%' },
    { color: '#FF9800', label: '45–65%' },
    { color: '#F44336', label: '65–80%' },
    { color: '#1565C0', label: '80%+' },
    { color: '#9E9E9E', label: 'No data' },
  ];
}
