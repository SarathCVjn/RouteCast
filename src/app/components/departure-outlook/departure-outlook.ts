import { Component, computed, input, output } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';
import { RAIN_BANDS, rainColor } from '../../models/rain-scale';
import { DepartureOption, departureAdvice } from '../../utils/departure-outlook';
import { hazardLevel } from '../../utils/precipitation';
import { ROAD_LABELS, roadLevel } from '../../utils/road-condition';

@Component({
  selector: 'app-departure-outlook',
  imports: [TuiIcon],
  templateUrl: './departure-outlook.html',
  styleUrl: './departure-outlook.scss',
})
export class DepartureOutlookComponent {
  readonly options = input.required<DepartureOption[]>();
  readonly choose = output<Date>();

  readonly advice = computed(() => departureAdvice(this.options(), RAIN_BANDS[0].max));
  readonly color = rainColor;
  readonly roadLabels = ROAD_LABELS;
  /**
   * Bar height only shows chance, so snow, road hazards and heavy or dangerous weather get an
   * icon. The warning colour is kept for possible ice and heavy or dangerous weather.
   */
  readonly icon = (option: DepartureOption) => {
    if (option.road === 'ice') return '@tui.triangle-alert';
    if (option.worst?.snow || option.road === 'snow') return '@tui.snowflake';
    return this.severe(option) ? '@tui.triangle-alert' : null;
  };
  readonly severe = (option: DepartureOption) =>
    Math.max(hazardLevel(option.worst), roadLevel(option.road)) >= 4;

  label(option: DepartureOption): string {
    if (option.peak === null) return `Leave ${this.when(option.departure)}, no forecast`;
    const worst = option.worst ? `, ${option.worst.label.toLowerCase()}` : '';
    const road = option.road ? `, ${ROAD_LABELS[option.road].toLowerCase()}` : '';
    return `Leave ${this.when(option.departure)}, peak chance ${option.peak}%${worst}${road}`;
  }

  time(date: Date): string {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  /** Adds the weekday once the window crosses midnight. */
  when(date: Date): string {
    const sameDay = date.toDateString() === this.options()[0].departure.toDateString();
    const day = sameDay ? '' : date.toLocaleDateString([], { weekday: 'short' }) + ' ';
    return day + this.time(date);
  }
}
