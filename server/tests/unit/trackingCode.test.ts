import { describe, expect, it } from 'vitest';
import { generateTrackingCode } from '../../src/utils/trackingCode.ts';

describe('generateTrackingCode', () => {
  it('generates 8-character codes with the B prefix and no ambiguous characters', () => {
    // Allowed alphabet excludes 0, 1, I and O
    const pattern = /^B[2-9A-HJ-NP-Z]{7}$/;
    for (let i = 0; i < 500; i++) {
      expect(generateTrackingCode()).toMatch(pattern);
    }
  });

  it('produces varied codes', () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateTrackingCode()));
    expect(codes.size).toBeGreaterThan(40);
  });
});
