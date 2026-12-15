import { describe, expect, it } from 'vitest';
import { isHeic } from '../../src/images/import';
describe('HEIC detection', () => {
  it('recognizes all HEIC and HEIF types and filename extensions', () => {
    for (const type of ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence']) expect(isHeic({ name: 'photo', type })).toBe(true);
    for (const name of ['IMG.HEIC', 'photo.heif']) expect(isHeic({ name, type: '' })).toBe(true);
    expect(isHeic({ name: 'photo.jpg', type: 'image/jpeg' })).toBe(false);
  });
});
