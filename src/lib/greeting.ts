export type Greeting = 'Bom dia' | 'Boa tarde' | 'Boa noite';

export function greetingForHour(hour: number): Greeting {
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  if (hour >= 18) return 'Boa noite';
  return 'Bom dia';
}

export function hourInTimeZone(date: Date, timeZone: string): number {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone });
  } catch {
    // Invalid/unknown IANA zone stored for the user: fall back to the runtime zone
    // instead of letting a RangeError break the whole page load.
    formatter = new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23' });
  }
  const parts = formatter.formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
  return hour % 24;
}

export function formatGreeting(date: Date, timeZone: string, name?: string | null): string {
  const greeting = greetingForHour(hourInTimeZone(date, timeZone));
  const trimmed = name?.trim();
  return trimmed ? `${greeting}, ${trimmed}` : greeting;
}
