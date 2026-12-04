// Turns enum values into labels that read cleanly in the interface.
import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'enumLabel' })
export class EnumPipe implements PipeTransform {
  transform(value: string): string {
    if (value === 'volunter_or_mentor') return 'Volunteer or mentor';
    const label = value.replace(/[_-]+/g, ' ');
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
}
