import { describe, it, expect } from 'vitest';
import {
  LIVING_ROOM_SPEEDS,
  nextSlideshowSpeed,
  pickRandomNextIndex,
  SLIDESHOW_SPEEDS,
  type SlideshowSpeed,
} from '@/lib/slideshow';

describe('nextSlideshowSpeed', () => {
  it('cycles off → 3s → 5s → 10s → off', () => {
    expect(nextSlideshowSpeed(null)).toBe(3);
    expect(nextSlideshowSpeed(3)).toBe(5);
    expect(nextSlideshowSpeed(5)).toBe(10);
    expect(nextSlideshowSpeed(10)).toBeNull();
  });

  it('returns to off after one full cycle, so the key always lets go', () => {
    let speed: SlideshowSpeed = null;
    for (let i = 0; i < SLIDESHOW_SPEEDS.length; i++) speed = nextSlideshowSpeed(speed);
    expect(speed).toBeNull();
  });

  it('never yields a speed outside the advertised set', () => {
    let speed: SlideshowSpeed = null;
    for (let i = 0; i < 20; i++) {
      speed = nextSlideshowSpeed(speed);
      expect(SLIDESHOW_SPEEDS).toContain(speed);
    }
  });

  it('re-enters the cycle from an unrecognised value rather than sticking', () => {
    expect(nextSlideshowSpeed(7 as SlideshowSpeed)).toBe(3);
  });

  it('exposes living-room speed presets', () => {
    expect(LIVING_ROOM_SPEEDS).toEqual([5, 10, 30]);
  });
});

describe('pickRandomNextIndex', () => {
  it('never picks the current index when album has multiple photos', () => {
    for (let r = 0; r <= 1; r += 0.1) {
      const next = pickRandomNextIndex(2, 5, () => r);
      expect(next).not.toBe(2);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThan(5);
    }
  });

  it('returns 0 when album has 0 or 1 photos', () => {
    expect(pickRandomNextIndex(0, 1, () => 0.5)).toBe(0);
    expect(pickRandomNextIndex(0, 0, () => 0.5)).toBe(0);
  });
});
