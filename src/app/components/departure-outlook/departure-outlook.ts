import { Component, computed, input, output } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';
import { RAIN_BANDS, rainColor } from '../../models/rain-scale';
import { DepartureOption, departureAdvice } from '../../utils/departure-outlook';
import { hazardLevel } from '../../utils/precipitation';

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
  /**
   * Bar height only shows chance, so snow and heavy or dangerous weather get an icon.
   * The warning colour is kept for heavy and dangerous.
   */
  readonly icon = (option: DepartureOption) => {
    if (option.worst?.snow) return '@tui.snowflake';
    return this.severe(option) ? '@tui.triangle-alert' : null;
  };
  readonly severe = (option: DepartureOption) => hazardLevel(option.worst) >= 4;

  label(option: DepartureOption): string {
    if (option.peak === null) return `Leave ${this.when(option.departure)}, no forecast`;
    const worst = option.worst ? `, ${option.worst.label.toLowerCase()}` : '';
    return `Leave ${this.when(option.departure)}, peak chance ${option.peak}%${worst}`;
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
