// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { useWakeLock } from '@/hooks/useWakeLock';

function Harness({ active }: { active: boolean }) {
  useWakeLock(active);
  return null;
}

describe('useWakeLock', () => {
  const originalWakeLock = Object.getOwnPropertyDescriptor(navigator, 'wakeLock');

  afterEach(() => {
    if (originalWakeLock) {
      Object.defineProperty(navigator, 'wakeLock', originalWakeLock);
    } else {
      delete (navigator as unknown as { wakeLock?: unknown }).wakeLock;
    }
    vi.restoreAllMocks();
  });

  it('acquires a screen wake lock when active and releases it when deactivated', async () => {
    const release = vi.fn(async () => {});
    const request = vi.fn(async () => ({ release }));
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });

    const { rerender, unmount } = render(<Harness active />);
    await act(async () => {});
    expect(request).toHaveBeenCalledWith('screen');
    expect(release).not.toHaveBeenCalled();

    rerender(<Harness active={false} />);
    await act(async () => {});
    expect(release).toHaveBeenCalledTimes(1);

    unmount();
  });

  it('re-acquires on visibilitychange when returning to foreground while active', async () => {
    const release = vi.fn(async () => {});
    const request = vi.fn(async () => ({ release }));
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });

    const { unmount } = render(<Harness active />);
    await act(async () => {});
    expect(request).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(request).toHaveBeenCalledTimes(2);

    unmount();
  });

  it('is a safe no-op when Wake Lock API is unsupported', () => {
    delete (navigator as unknown as { wakeLock?: unknown }).wakeLock;
    const { unmount } = render(<Harness active />);
    unmount();
  });
});
