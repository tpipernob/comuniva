import { describe, expect, it } from 'vitest';
import {
  buildGuardianCallUrl,
  buildGuardianWhatsAppUrl,
  formatChildAgeLabel,
} from './kids-helpers';

describe('buildGuardianCallUrl', () => {
  it('builds tel: URLs for 10/11-digit Brazilian phones (raw and formatted)', () => {
    expect(buildGuardianCallUrl('11999990000')).toBe('tel:11999990000');
    expect(buildGuardianCallUrl('(11) 99999-0000')).toBe('tel:11999990000');
    expect(buildGuardianCallUrl('(11) 3333-4444')).toBe('tel:1133334444');
  });

  it('preserves + prefix for international and 55-prefixed Brazilian numbers', () => {
    expect(buildGuardianCallUrl('+55 (11) 98888-7777')).toBe('tel:+5511988887777');
    expect(buildGuardianCallUrl('5511988887777')).toBe('tel:+5511988887777');
    expect(buildGuardianCallUrl('551133334444')).toBe('tel:+551133334444');
    expect(buildGuardianCallUrl('+1 (415) 555-0199')).toBe('tel:+14155550199');
  });

  it('supports 8/9-digit local numbers', () => {
    expect(buildGuardianCallUrl('99999-0000')).toBe('tel:999990000');
    expect(buildGuardianCallUrl('3333-4444')).toBe('tel:33334444');
  });

  it('returns null for empty, invalid, or short inputs', () => {
    expect(buildGuardianCallUrl('')).toBeNull();
    expect(buildGuardianCallUrl('   ')).toBeNull();
    expect(buildGuardianCallUrl('12345')).toBeNull();
    expect(buildGuardianCallUrl(null)).toBeNull();
    expect(buildGuardianCallUrl(undefined)).toBeNull();
  });
});

describe('buildGuardianWhatsAppUrl', () => {
  it('prepends 55 for 10/11-digit Brazilian phones (raw and formatted)', () => {
    expect(buildGuardianWhatsAppUrl('11999990000')).toBe('https://wa.me/5511999990000');
    expect(buildGuardianWhatsAppUrl('(11) 99999-0000')).toBe('https://wa.me/5511999990000');
    expect(buildGuardianWhatsAppUrl('(11) 3333-4444')).toBe('https://wa.me/551133334444');
  });

  it('keeps country code for international numbers', () => {
    expect(buildGuardianWhatsAppUrl('+55 (11) 98888-7777')).toBe('https://wa.me/5511988887777');
    expect(buildGuardianWhatsAppUrl('5511988887777')).toBe('https://wa.me/5511988887777');
  });

  it('returns null for local 8/9-digit numbers and invalid inputs', () => {
    expect(buildGuardianWhatsAppUrl('99999-0000')).toBeNull();
    expect(buildGuardianWhatsAppUrl('3333-4444')).toBeNull();
    expect(buildGuardianWhatsAppUrl('')).toBeNull();
    expect(buildGuardianWhatsAppUrl('12345')).toBeNull();
    expect(buildGuardianWhatsAppUrl(null)).toBeNull();
    expect(buildGuardianWhatsAppUrl(undefined)).toBeNull();
  });
});

describe('formatChildAgeLabel', () => {
  it('formats infant, singular, and plural ages in Portuguese', () => {
    expect(formatChildAgeLabel(0)).toBe('< 1 ano');
    expect(formatChildAgeLabel(1)).toBe('1 ano');
    expect(formatChildAgeLabel(4)).toBe('4 anos');
  });
});
