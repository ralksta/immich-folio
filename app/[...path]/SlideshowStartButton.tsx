'use client';

/** Starts the living-room slideshow in PhotoGrid from the server-rendered album header. */
export function SlideshowStartButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="album-header__slideshow"
      onClick={() => window.dispatchEvent(new CustomEvent('folio:start-slideshow'))}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polygon points="6 4 20 12 6 20 6 4" />
      </svg>
      {label}
    </button>
  );
}
