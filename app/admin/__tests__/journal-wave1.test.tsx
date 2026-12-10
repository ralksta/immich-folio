// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import {
  COALESCE_MS,
  MAX_HISTORY,
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type EditorSnapshot,
} from '../components/journal/editorHistory';
import {
  applyInlineLink,
  applyInlineMarker,
  splitOnDoubleEnter,
} from '../components/inlineMarkdownShortcuts';
import AssetPicker, { resetLastPickerSource } from '../components/AssetPicker';
import { JournalEditor } from '../components/journal/JournalEditor';
import { NotificationProvider } from '../components/Notifications';
import { ConfirmProvider } from '../components/ConfirmDialog';

const snap = (text: string, ids = ['blk-1']): EditorSnapshot => ({
  frontmatter: { title: 'Test' },
  blocks: [{ type: 'paragraph', html: text }],
  blockIds: ids,
});

describe('editorHistory', () => {
  it('pushes, undoes, redoes, and truncates future on a new edit', () => {
    let h = createHistory(snap('one'));
    expect(canUndo(h)).toBe(false);
    expect(canRedo(h)).toBe(false);

    h = pushHistory(h, snap('two'), { coalesce: false, now: 1000 });
    h = pushHistory(h, snap('three'), { coalesce: false, now: 2000 });
    expect(canUndo(h)).toBe(true);
    expect(h.present.blocks[0]).toEqual({ type: 'paragraph', html: 'three' });

    h = undoHistory(h)!;
    expect(h.present.blocks[0]).toEqual({ type: 'paragraph', html: 'two' });
    expect(canRedo(h)).toBe(true);

    h = redoHistory(h)!;
    expect(h.present.blocks[0]).toEqual({ type: 'paragraph', html: 'three' });
    expect(canRedo(h)).toBe(false);

    h = undoHistory(h)!;
    h = pushHistory(h, snap('branch'), { coalesce: false, now: 3000 });
    expect(canRedo(h)).toBe(false);
    expect(h.past).toHaveLength(2);
  });

  it('coalesces typing within the coalesce window and splits after it', () => {
    let h = createHistory(snap(''));
    h = pushHistory(h, snap('H'), { coalesce: true, now: 1000 });
    h = pushHistory(h, snap('He'), { coalesce: true, now: 1000 + 200 });
    h = pushHistory(h, snap('Hey'), { coalesce: true, now: 1000 + 400 });
    expect(h.past).toHaveLength(1);

    h = pushHistory(h, snap('Hey!'), { coalesce: true, now: 1000 + 400 + COALESCE_MS + 10 });
    expect(h.past).toHaveLength(2);

    h = pushHistory(h, snap('Hey!', ['blk-1', 'blk-2']), {
      coalesce: false,
      now: 1000 + 400 + COALESCE_MS + 20,
    });
    expect(h.past).toHaveLength(3);
  });

  it('caps past history at MAX_HISTORY', () => {
    let h = createHistory(snap('0'));
    for (let i = 1; i <= MAX_HISTORY + 15; i++) {
      h = pushHistory(h, snap(String(i)), { coalesce: false, now: i * 1000 });
    }
    expect(h.past).toHaveLength(MAX_HISTORY);
    expect(undoHistory(h)?.present.blocks[0]).toEqual({
      type: 'paragraph',
      html: String(MAX_HISTORY + 14),
    });
  });
});

describe('inlineMarkdownShortcuts', () => {
  it('wraps and unwraps bold and italic markers cleanly', () => {
    const bold = applyInlineMarker('Hello world', 6, 11, '**');
    expect(bold).toEqual({ value: 'Hello **world**', selectionStart: 8, selectionEnd: 13 });

    const unwrapInner = applyInlineMarker(bold.value, bold.selectionStart, bold.selectionEnd, '**');
    expect(unwrapInner).toEqual({ value: 'Hello world', selectionStart: 6, selectionEnd: 11 });

    const unwrapOuter = applyInlineMarker('Hello **world**', 6, 15, '**');
    expect(unwrapOuter).toEqual({ value: 'Hello world', selectionStart: 6, selectionEnd: 11 });

    const italic = applyInlineMarker('Hello **world**', 8, 13, '*');
    expect(italic).toEqual({ value: 'Hello ***world***', selectionStart: 9, selectionEnd: 14 });

    const empty = applyInlineMarker('ab', 1, 1, '*');
    expect(empty).toEqual({ value: 'a**b', selectionStart: 2, selectionEnd: 2 });
  });

  it('creates markdown links from text, URLs, or empty selection', () => {
    expect(applyInlineLink('Visit Immich now', 6, 12)).toEqual({
      value: 'Visit [Immich](https://) now',
      selectionStart: 15,
      selectionEnd: 23,
    });

    expect(applyInlineLink('See https://immich.app', 4, 22)).toEqual({
      value: 'See [link](https://immich.app)',
      selectionStart: 5,
      selectionEnd: 9,
    });

    expect(applyInlineLink('', 0, 0)).toEqual({
      value: '[text](https://)',
      selectionStart: 7,
      selectionEnd: 15,
    });
  });

  it('splits paragraph only when Enter is pressed on a trailing blank line', () => {
    expect(splitOnDoubleEnter('First paragraph\n', 16, 16)).toEqual({
      before: 'First paragraph',
      after: '',
    });
    expect(splitOnDoubleEnter('First\nSecond', 6, 6)).toEqual({
      before: 'First',
      after: 'Second',
    });
    expect(splitOnDoubleEnter('Single line', 11, 11)).toBeNull();
    expect(splitOnDoubleEnter('Hello\n', 2, 5)).toBeNull();
  });
});

describe('AssetPicker album memory', () => {
  beforeEach(() => {
    resetLastPickerSource();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('remembers the last chosen album across reopenings', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/admin/albums') {
        return new Response(
          JSON.stringify({
            albums: [{ id: 'alb-iceland', albumName: 'Iceland', assetCount: 1 }],
          }),
          { status: 200 },
        );
      }
      if (url === '/api/admin/albums/alb-iceland/assets') {
        return new Response(
          JSON.stringify({
            assets: [
              {
                id: 'img-1',
                originalFileName: 'glacier.jpg',
                fileCreatedAt: '2026-08-01T10:00:00.000Z',
                isFavorite: false,
              },
            ],
            nextPage: null,
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ assets: [], nextPage: null }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { unmount } = render(
      <AssetPicker enableAlbumSelection onSelect={() => {}} onClose={() => {}} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Albums' }));
    const albumBtn = await screen.findByRole('button', { name: /Iceland/ });
    fireEvent.click(albumBtn);
    await screen.findByRole('button', { name: /glacier\.jpg/ });
    unmount();

    render(<AssetPicker enableAlbumSelection onSelect={() => {}} onClose={() => {}} />);
    await screen.findByRole('button', { name: /glacier\.jpg/ });
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/albums/alb-iceland/assets');
  });
});

describe('JournalEditor Wave 1 workflows', () => {
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    });
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function stubEntry(rawMarkdown: string) {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ entry: { slug: 'wave1', rawMarkdown }, version: 'v1' }), {
            status: 200,
          }),
      ),
    );
  }

  it('opens a blank entry ready to type without dummy text or dirty state', async () => {
    stubEntry('---\ntitle: "Fresh"\ndraft: true\n---\n');
    render(
      <NotificationProvider>
        <ConfirmProvider>
          <JournalEditor slug="wave1" onBack={() => {}} />
        </ConfirmProvider>
      </NotificationProvider>,
    );

    const textarea = (await screen.findByLabelText('Text')) as HTMLTextAreaElement;
    expect(textarea.value).toBe('');
    expect((screen.getByRole('button', { name: /Saved/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('supports in-place insert, double-Enter paragraph split, and Undo/Redo including delete toast', async () => {
    stubEntry('---\ntitle: "Story"\n---\n\nFirst paragraph.\n');
    render(
      <NotificationProvider>
        <ConfirmProvider>
          <JournalEditor slug="wave1" onBack={() => {}} />
        </ConfirmProvider>
      </NotificationProvider>,
    );

    const textarea = (await screen.findByLabelText('Text')) as HTMLTextAreaElement;

    // Double-Enter splits paragraph into two
    fireEvent.change(textarea, { target: { value: 'First paragraph.\n' } });
    textarea.setSelectionRange(17, 17);
    fireEvent.keyDown(textarea, { key: 'Enter' });

    await waitFor(() => expect(screen.getAllByLabelText('Text')).toHaveLength(2));
    expect((screen.getAllByLabelText('Text')[0] as HTMLTextAreaElement).value).toBe(
      'First paragraph.',
    );

    // Undo restores single paragraph; Redo brings the split back
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.getAllByLabelText('Text')).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    await waitFor(() => expect(screen.getAllByLabelText('Text')).toHaveLength(2));

    // Delete block shows Undo toast and restores block when clicked
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete block' })[1]);
    await waitFor(() => expect(screen.getAllByLabelText('Text')).toHaveLength(1));
    await screen.findByText('Block removed');
    // Two "Undo" buttons exist now (topbar + toast); clicking the toast action restores the block.
    const allUndos = screen.getAllByRole('button', { name: 'Undo' });
    expect(allUndos).toHaveLength(2);
    fireEvent.click(allUndos[1]);
    await waitFor(() => expect(screen.getAllByLabelText('Text')).toHaveLength(2));

    // In-place insert between blocks inserts a heading at index 1
    const insertButtons = screen.getAllByRole('button', { name: 'Insert block here' });
    fireEvent.click(insertButtons[1]);
    const insertMenu = screen.getByRole('menu', { name: 'Insert block here' });
    fireEvent.click(within(insertMenu).getByRole('button', { name: '+ Heading' }));
    await waitFor(() => expect(screen.getByPlaceholderText('Heading...')).toBeTruthy());
  });
});
