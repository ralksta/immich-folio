// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { JournalReadingProgress } from '../JournalReadingProgress';

afterEach(() => {
  cleanup();
});

describe('JournalReadingProgress', () => {
  it('renders an aria-hidden reading progress bar and updates on scroll', async () => {
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      value: 2000,
      configurable: true,
    });
    Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });

    const { container } = render(<JournalReadingProgress />);
    const wrapper = container.querySelector('.journal-reading-progress');
    const bar = container.querySelector('.journal-reading-progress__bar') as HTMLElement;
    expect(wrapper?.getAttribute('aria-hidden')).toBe('true');
    expect(bar.style.transform).toBe('scaleX(0)');

    await act(async () => {
      Object.defineProperty(window, 'scrollY', { value: 500, writable: true, configurable: true });
      fireEvent.scroll(window);
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(bar.style.transform).toBe('scaleX(0.5)');
  });
});
