import { describe, expect, it } from 'vitest';

import { formatGreeting, greetingForHour, hourInTimeZone } from '../greeting';

describe('greetingForHour', () => {
  it('usa Bom dia de 00:00 a 11:59', () => {
    expect(greetingForHour(0)).toBe('Bom dia');
    expect(greetingForHour(6)).toBe('Bom dia');
    expect(greetingForHour(11)).toBe('Bom dia');
  });

  it('usa Boa tarde de 12:00 a 17:59', () => {
    expect(greetingForHour(12)).toBe('Boa tarde');
    expect(greetingForHour(17)).toBe('Boa tarde');
  });

  it('usa Boa noite de 18:00 a 23:59', () => {
    expect(greetingForHour(18)).toBe('Boa noite');
    expect(greetingForHour(23)).toBe('Boa noite');
  });
});

describe('formatGreeting', () => {
  const recife = 'America/Recife';

  it('respeita as bordas no fuso do aluno', () => {
    expect(formatGreeting(new Date('2026-12-12T03:00:00Z'), recife, 'Pedro Luna')).toBe(
      'Bom dia, Pedro Luna',
    );
    expect(formatGreeting(new Date('2026-12-12T14:59:00Z'), recife, 'Pedro Luna')).toBe(
      'Bom dia, Pedro Luna',
    );
    expect(formatGreeting(new Date('2026-12-12T15:00:00Z'), recife, 'Pedro Luna')).toBe(
      'Boa tarde, Pedro Luna',
    );
    expect(formatGreeting(new Date('2026-12-12T20:59:00Z'), recife, 'Pedro Luna')).toBe(
      'Boa tarde, Pedro Luna',
    );
    expect(formatGreeting(new Date('2026-12-12T21:00:00Z'), recife, 'Pedro Luna')).toBe(
      'Boa noite, Pedro Luna',
    );
    expect(formatGreeting(new Date('2026-12-13T02:59:00Z'), recife, 'Pedro Luna')).toBe(
      'Boa noite, Pedro Luna',
    );
  });

  it('sem nome, saudação sozinha sem vírgula', () => {
    expect(formatGreeting(new Date('2026-12-12T15:00:00Z'), recife)).toBe('Boa tarde');
    expect(formatGreeting(new Date('2026-12-12T15:00:00Z'), recife, '  ')).toBe('Boa tarde');
    expect(formatGreeting(new Date('2026-12-12T15:00:00Z'), recife, null)).toBe('Boa tarde');
  });

  it('lê a hora no fuso informado', () => {
    expect(hourInTimeZone(new Date('2026-12-12T15:00:00Z'), recife)).toBe(12);
    expect(hourInTimeZone(new Date('2026-12-12T15:00:00Z'), 'UTC')).toBe(15);
  });
});

describe('hourInTimeZone com fuso inválido', () => {
  it('não lança e cai no fuso do runtime', () => {
    expect(() => hourInTimeZone(new Date('2026-12-12T15:00:00Z'), 'Not/AZone')).not.toThrow();
  });
});
