'use client';

import { useEffect, useState } from 'react';

/**
 * Thin accent bar under the header showing reading progress through a
 * journal entry. Hidden from assistive tech because scroll position is
 * already exposed natively by the viewport.
 */
export function JournalReadingProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let raf = 0;

    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const maxScroll = doc.scrollHeight - window.innerHeight;
      if (maxScroll <= 0) {
        setProgress(0);
        return;
      }
      setProgress(Math.min(1, Math.max(0, window.scrollY / maxScroll)));
    };

    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  return (
    <div className="journal-reading-progress" aria-hidden="true">
      <div className="journal-reading-progress__bar" style={{ transform: `scaleX(${progress})` }} />
    </div>
  );
}
