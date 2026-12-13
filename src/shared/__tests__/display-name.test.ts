import { describe, expect, it } from 'vitest';

import {
  displayNameFromEmail,
  greetingNameFromEmail,
  resolveDisplayName,
  resolveGreetingName,
  storedDisplayName,
} from '../display-name';

describe('display name', () => {
  it('trims the stored name and treats blanks as absent', () => {
    expect(storedDisplayName('Pedro Luna')).toBe('Pedro Luna');
    expect(storedDisplayName('  Pedro Luna  ')).toBe('Pedro Luna');
    expect(storedDisplayName(null)).toBeNull();
    expect(storedDisplayName(undefined)).toBeNull();
    expect(storedDisplayName('   ')).toBeNull();
  });

  it('falls back to the email only for public display', () => {
    expect(resolveDisplayName(null, 'pedro.luna@exemplo.com')).toBe('Pedro Luna');
    expect(resolveDisplayName('Pedro L.', 'pedro.luna@exemplo.com')).toBe('Pedro L.');
    expect(displayNameFromEmail('@exemplo.com')).toBe('Estudante');
  });
});

describe('greeting name from email', () => {
  it('uses only the first name when the email has just the first name', () => {
    expect(greetingNameFromEmail('pedro@exemplo.com')).toBe('Pedro');
    expect(greetingNameFromEmail('maria@exemplo.com')).toBe('Maria');
  });

  it('adds the first surname when surnames are fully written glued', () => {
    expect(greetingNameFromEmail('pedrolunacarvalho@outlook.com')).toBe('Pedro Luna');
    expect(greetingNameFromEmail('pedrosilva@exemplo.com')).toBe('Pedro Silva');
    expect(greetingNameFromEmail('anasilvasouza@exemplo.com')).toBe('Ana Silva');
  });

  it('never turns initials into a surname', () => {
    expect(greetingNameFromEmail('pedrolc@outlook.com')).toBe('Pedro');
    expect(greetingNameFromEmail('pedrol@exemplo.com')).toBe('Pedro');
    expect(greetingNameFromEmail('pedro.l.c@exemplo.com')).toBe('Pedro');
    expect(greetingNameFromEmail('pedro.l@exemplo.com')).toBe('Pedro');
  });

  it('treats separators as a fully written surname', () => {
    expect(greetingNameFromEmail('pedro.luna@exemplo.com')).toBe('Pedro Luna');
    expect(greetingNameFromEmail('pedro_luna@exemplo.com')).toBe('Pedro Luna');
    expect(greetingNameFromEmail('pedro-luna@exemplo.com')).toBe('Pedro Luna');
    expect(greetingNameFromEmail('pedro.luna.carvalho@exemplo.com')).toBe('Pedro Luna');
    expect(greetingNameFromEmail('maria.clara.souza@exemplo.com')).toBe('Maria Souza');
  });

  it('ignores trailing digits and plus tags', () => {
    expect(greetingNameFromEmail('pedro123@exemplo.com')).toBe('Pedro');
    expect(greetingNameFromEmail('pedroluna2026@exemplo.com')).toBe('Pedro Luna');
    expect(greetingNameFromEmail('pedro.luna123@exemplo.com')).toBe('Pedro Luna');
    expect(greetingNameFromEmail('pedro+pulso@exemplo.com')).toBe('Pedro');
  });

  it('falls back to first name only when the glued remainder is unknown', () => {
    expect(greetingNameFromEmail('pedroxyzabc@exemplo.com')).toBe('Pedro');
    expect(greetingNameFromEmail('mariaclara@exemplo.com')).toBe('Maria');
  });

  it('returns null when no first name is safely identifiable', () => {
    expect(greetingNameFromEmail('xyz@exemplo.com')).toBeNull();
    expect(greetingNameFromEmail('contato@exemplo.com')).toBeNull();
    expect(greetingNameFromEmail('p.luna@exemplo.com')).toBeNull();
    expect(greetingNameFromEmail('@exemplo.com')).toBeNull();
    expect(greetingNameFromEmail('123@exemplo.com')).toBeNull();
  });

  it('restores accents for known names', () => {
    expect(greetingNameFromEmail('joaosilva@exemplo.com')).toBe('João Silva');
    expect(greetingNameFromEmail('joao.araujo@exemplo.com')).toBe('João Araújo');
  });
});

describe('resolve greeting name', () => {
  it('prefers the saved display name over the email derivation', () => {
    expect(resolveGreetingName('Pedro L.', 'pedrolunacarvalho@outlook.com')).toBe('Pedro L.');
  });

  it('derives from the email when nothing is saved', () => {
    expect(resolveGreetingName(null, 'pedrolunacarvalho@outlook.com')).toBe('Pedro Luna');
    expect(resolveGreetingName('  ', 'pedrolc@outlook.com')).toBe('Pedro');
    expect(resolveGreetingName(undefined, 'xyz@exemplo.com')).toBeNull();
  });
});
