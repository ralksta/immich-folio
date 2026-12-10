export interface TextEditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

/**
 * Wrap or unwrap the selected range with a symmetric inline markdown marker
 * (`**` for bold, `*` for italic). Handles both the case where the selection
 * includes the markers and where the markers sit right outside the selection.
 */
export function applyInlineMarker(
  value: string,
  start: number,
  end: number,
  marker: '**' | '*',
): TextEditResult {
  const len = marker.length;
  const selected = value.slice(start, end);

  // Selected text itself starts and ends with the marker (e.g. "**bold**")
  if (selected.length >= len * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
    const inner = selected.slice(len, selected.length - len);
    return {
      value: value.slice(0, start) + inner + value.slice(end),
      selectionStart: start,
      selectionEnd: start + inner.length,
    };
  }

  // Markers sit immediately outside the selection (e.g. **"bold"**)
  const beforeOk = start >= len && value.slice(start - len, start) === marker;
  const afterOk = value.slice(end, end + len) === marker;
  // For single `*`, avoid mistaking `**bold**` outer stars when unwrapping `*`
  const outerIsDouble =
    marker === '*' &&
    start >= 2 &&
    value.slice(start - 2, start) === '**' &&
    value.slice(end, end + 2) === '**';

  if (beforeOk && afterOk && !outerIsDouble) {
    return {
      value: value.slice(0, start - len) + selected + value.slice(end + len),
      selectionStart: start - len,
      selectionEnd: end - len,
    };
  }

  const next = value.slice(0, start) + marker + selected + marker + value.slice(end);
  if (start === end) {
    // Empty selection: place caret between the inserted markers.
    return {
      value: next,
      selectionStart: start + len,
      selectionEnd: start + len,
    };
  }
  return {
    value: next,
    selectionStart: start + len,
    selectionEnd: end + len,
  };
}

/**
 * Wrap selection into a markdown link `[label](url)` and select the part most
 * likely to be edited next (the URL for text selections, or `link` if a URL
 * was selected).
 */
export function applyInlineLink(value: string, start: number, end: number): TextEditResult {
  const selected = value.slice(start, end);
  if (/^https?:\/\/\S+$/i.test(selected.trim())) {
    const url = selected.trim();
    const label = 'link';
    const insertion = `[${label}](${url})`;
    return {
      value: value.slice(0, start) + insertion + value.slice(end),
      selectionStart: start + 1,
      selectionEnd: start + 1 + label.length,
    };
  }

  const label = selected || 'text';
  const urlPlaceholder = 'https://';
  const insertion = `[${label}](${urlPlaceholder})`;
  const urlStart = start + 1 + label.length + 2;
  return {
    value: value.slice(0, start) + insertion + value.slice(end),
    selectionStart: urlStart,
    selectionEnd: urlStart + urlPlaceholder.length,
  };
}

/**
 * Detect Enter pressed at the start of a blank trailing line (`...\n|`) so a
 * single paragraph textarea can split cleanly into two separate paragraph
 * blocks instead of waiting for a save/reload round trip.
 */
export function splitOnDoubleEnter(
  value: string,
  cursorStart: number,
  cursorEnd: number,
): { before: string; after: string } | null {
  if (cursorStart !== cursorEnd) return null;
  const head = value.slice(0, cursorStart);
  if (!head.endsWith('\n')) return null;

  const before = head.replace(/\n+$/, '');
  const after = value.slice(cursorEnd).replace(/^\n+/, '');
  return { before, after };
}
