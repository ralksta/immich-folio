// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { dropAssetOntoBlock, mergePhotoBlockIntoTarget } from '../components/journal/blockOps';
import { FilmstripPanel } from '../components/journal/FilmstripPanel';
import { JournalEditor } from '../components/journal/JournalEditor';
import { NotificationProvider } from '../components/Notifications';
import { ConfirmProvider } from '../components/ConfirmDialog';

describe('Wave 3 magnetic photo snap helpers', () => {
  it('dropAssetOntoBlock upgrades photo -> pair -> grid and appends to grids', () => {
    const blocks = [
      { type: 'photo' as const, assetId: 'a1', caption: 'Morning', layout: 'contained' as const },
      { type: 'paragraph' as const, html: 'Story' },
    ];

    // Non-photo target cannot absorb a photo
    expect(dropAssetOntoBlock(blocks, 1, 'a2')).toBeNull();
    // Duplicate asset onto same single photo is ignored
    expect(dropAssetOntoBlock(blocks, 0, 'a1')).toBeNull();

    // Photo + dropped asset -> Pair
    const paired = dropAssetOntoBlock(blocks, 0, 'a2')!;
    expect(paired[0]).toEqual({
      type: 'photo-pair',
      assetIds: ['a1', 'a2'],
      caption: 'Morning',
    });

    // Pair + dropped asset -> Grid
    const gridded = dropAssetOntoBlock(paired, 0, 'a3')!;
    expect(gridded[0]).toEqual({
      type: 'photo-grid',
      assetIds: ['a1', 'a2', 'a3'],
      caption: 'Morning',
    });

    // Grid + dropped asset -> Appends
    const appended = dropAssetOntoBlock(gridded, 0, 'a4')!;
    expect(appended[0]).toEqual({
      type: 'photo-grid',
      assetIds: ['a1', 'a2', 'a3', 'a4'],
      caption: 'Morning',
    });
  });

  it('dropAssetOntoBlock fills an empty slot before promoting', () => {
    const withEmptyPhoto = [
      { type: 'photo' as const, assetId: '', caption: '', layout: 'contained' as const },
    ];
    expect(dropAssetOntoBlock(withEmptyPhoto, 0, 'x1')).toEqual([
      { type: 'photo', assetId: 'x1', caption: '', layout: 'contained' },
    ]);

    const withEmptyPairSlot = [
      { type: 'photo-pair' as const, assetIds: ['a1', ''] as [string, string], caption: '' },
    ];
    expect(dropAssetOntoBlock(withEmptyPairSlot, 0, 'a2')).toEqual([
      { type: 'photo-pair', assetIds: ['a1', 'a2'], caption: '' },
    ]);
  });

  it('mergePhotoBlockIntoTarget combines an existing photo block into another photo/pair and removes source', () => {
    const blocks = [
      { type: 'photo' as const, assetId: 'p1', caption: 'Start', layout: 'contained' as const },
      { type: 'paragraph' as const, html: 'Between' },
      { type: 'photo' as const, assetId: 'p2', caption: 'End', layout: 'wide' as const },
    ];

    const res = mergePhotoBlockIntoTarget(blocks, 2, 0)!;
    expect(res.removedIndex).toBe(2);
    expect(res.blocks).toEqual([
      { type: 'photo-pair', assetIds: ['p1', 'p2'], caption: 'Start · End' },
      { type: 'paragraph', html: 'Between' },
    ]);

    // Non-photo source returns null
    expect(mergePhotoBlockIntoTarget(blocks, 1, 0)).toBeNull();
  });
});

describe('Wave 3 FilmstripPanel', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('loads favorites, toggles CLIP smart search (and fallback notice), marks used photos, and inserts on click', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        urls.push(url);
        if (url.includes('mode=smart')) {
          return new Response(
            JSON.stringify({
              assets: [
                {
                  id: 'u-clip',
                  originalFileName: 'sunset.jpg',
                  fileCreatedAt: '2025-07-01T18:00:00.000Z',
                  isFavorite: true,
                },
              ],
              nextPage: null,
              smartFallback: true,
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            assets: [
              {
                id: 'u-used',
                originalFileName: 'used-shot.jpg',
                fileCreatedAt: '2025-07-01T10:00:00.000Z',
                isFavorite: true,
              },
              {
                id: 'u-free',
                originalFileName: 'unused-shot.jpg',
                fileCreatedAt: '2025-07-01T11:00:00.000Z',
                isFavorite: false,
              },
            ],
            nextPage: null,
          }),
          { status: 200 },
        );
      }),
    );

    const onInsert = vi.fn();
    render(
      <DndContext>
        <FilmstripPanel
          usedAssetIds={new Set(['u-used'])}
          albumList={null}
          onEnsureAlbums={async () => []}
          onInsertAsset={onInsert}
        />
      </DndContext>,
    );

    const usedTile = await screen.findByRole('button', { name: /used-shot\.jpg.*In story/ });
    expect(usedTile.className).toContain('is-used');

    const freeTile = screen.getByRole('button', { name: 'unused-shot.jpg' });
    fireEvent.click(freeTile);
    expect(onInsert).toHaveBeenCalledWith('u-free');

    // Enable CLIP Smart Search & submit query
    const smartBtn = screen.getByRole('button', { name: 'Smart' });
    fireEvent.click(smartBtn);
    expect(smartBtn.getAttribute('aria-pressed')).toBe('true');

    const searchInput = screen.getByLabelText('Search photos');
    fireEvent.change(searchInput, { target: { value: 'sunset' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    expect(await screen.findByRole('button', { name: /sunset\.jpg/ })).toBeTruthy();
    expect(urls.some((u) => u.includes('mode=smart') && u.includes('q=sunset'))).toBe(true);
    expect(
      screen.getByText(
        'Smart search was unavailable — showing filename/description matches instead.',
      ),
    ).toBeTruthy();
  });
});

describe('Wave 3 JournalEditor side-panel modes & album smart option', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn(() => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    });
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('switches cleanly between Focus, Filmstrip (also via Cmd/Ctrl+Shift+F), and Preview, and exposes Smart layout on album blocks', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const s = String(input);
        if (s === '/api/admin/journal/story-w3') {
          return new Response(
            JSON.stringify({
              entry: {
                slug: 'story-w3',
                rawMarkdown: '---\ntitle: "Wave 3"\n---\n\n::album alb-1\nlayout: smart\n',
              },
              version: 'v1',
            }),
            { status: 200 },
          );
        }
        if (s.includes('/api/admin/albums/alb-1/assets')) {
          return new Response(
            JSON.stringify({
              assets: [
                {
                  id: 'p1',
                  type: 'IMAGE',
                  originalFileName: 'p1.jpg',
                  fileCreatedAt: '2025-07-01T10:00:00.000Z',
                  isFavorite: true,
                  aspectRatio: 1.5,
                },
              ],
              nextPage: null,
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ albums: [], assets: [], nextPage: null }), {
          status: 200,
        });
      }),
    );

    render(
      <NotificationProvider>
        <ConfirmProvider>
          <JournalEditor slug="story-w3" onBack={() => {}} />
        </ConfirmProvider>
      </NotificationProvider>,
    );

    const layoutSelect = (await screen.findByLabelText('Layout')) as HTMLSelectElement;
    expect(layoutSelect.value).toBe('smart');
    expect(
      screen.getByRole('option', { name: 'Smart Editorial Rhythm (auto pairs & wides)' }),
    ).toBeTruthy();

    // Open Filmstrip via shortcut Cmd/Ctrl+Shift+F
    fireEvent.keyDown(window, { key: 'F', metaKey: true, shiftKey: true });
    expect(await screen.findByRole('button', { name: /p1\.jpg/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filmstrip' }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    // Switch to Preview via button
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    await waitFor(() => expect(document.querySelector('.journal-preview-frame')).toBeTruthy());

    // Switch back to Focus
    fireEvent.click(screen.getByRole('button', { name: 'Focus' }));
    expect(document.querySelector('.journal-editor-single')).toBeTruthy();
  });
});
