/**
 * Slideshow speeds for the lightbox (#473).
 *
 * Three speeds and off, cycled by one key, so a gallery can be left running at
 * an exhibition, a fair booth or on a second screen without the viewer growing
 * a control of its own.
 */

/** Seconds between advances for keyboard `s` cycle, slowest last. `null` is off. */
export const SLIDESHOW_SPEEDS = [null, 3, 5, 10] as const;

/** Living-room / TV slideshow speed options offered in the viewer bar. */
export const LIVING_ROOM_SPEEDS = [5, 10, 30] as const;

export type SlideshowSpeed = null | 3 | 5 | 10 | 30;

/**
 * The next speed in the cycle: off → 3s → 5s → 10s → off.
 *
 * An unrecognised value returns the first speed, so the cycle can always be
 * re-entered rather than sticking.
 */
export function nextSlideshowSpeed(current: SlideshowSpeed): SlideshowSpeed {
  const position = SLIDESHOW_SPEEDS.indexOf(current as (typeof SLIDESHOW_SPEEDS)[number]);
  if (position === -1) return SLIDESHOW_SPEEDS[1];
  return SLIDESHOW_SPEEDS[(position + 1) % SLIDESHOW_SPEEDS.length];
}

/**
 * Picks a random index in `[0, length)` that differs from `currentIndex`
 * whenever `length > 1`, so shuffle mode never repeats the same frame twice
 * in a row.
 */
export function pickRandomNextIndex(
  currentIndex: number,
  length: number,
  rand: () => number = Math.random,
): number {
  if (length <= 1) return 0;
  const normalizedCurrent = Math.max(0, Math.min(length - 1, currentIndex));
  const offset = 1 + Math.floor(Math.min(0.999999, Math.max(0, rand())) * (length - 1));
  return (normalizedCurrent + offset) % length;
}
