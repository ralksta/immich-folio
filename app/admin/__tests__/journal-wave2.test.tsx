// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import {
  createUnifiedPhotoBlock,
  pairWithNextPhoto,
  reorderGridPhotos,
  splitPhotoPair,
} from '../components/journal/blockOps';
import { AlbumLighttableModal } from '../components/journal/AlbumLighttableModal';
import { JournalEditor } from '../components/journal/JournalEditor';
import { NotificationProvider } from '../components/Notifications';
import { ConfirmProvider } from '../components/ConfirmDialog';

describe('Wave 2 block morphing helpers', () => {
  it('creates unified photo, pair, or grid from selection count', () => {
    expect(createUnifiedPhotoBlock([])).toBeNull();
    expect(createUnifiedPhotoBlock(['a'])).toEqual({
      type: 'photo',
      assetId: 'a',
      caption: '',
      layout: 'contained',
    });
    expect(createUnifiedPhotoBlock(['a', 'b'])).toEqual({
      type: 'photo-pair',
      assetIds: ['a', 'b'],
      caption: '',
    });
    expect(createUnifiedPhotoBlock(['a', 'b', 'c'])).toEqual({
      type: 'photo-grid',
      assetIds: ['a', 'b', 'c'],
      caption: '',
    });
  });

  it('pairs adjacent photos, splits a pair back into two, and reorders grid tiles', () => {
    const blocks = [
      { type: 'photo' as const, assetId: 'a', caption: 'Left', layout: 'contained' as const },
      { type: 'photo' as const, assetId: 'b', caption: 'Right', layout: 'wide' as const },
    ];
    const paired = pairWithNextPhoto(blocks, 0)!;
    expect(paired).toEqual([{ type: 'photo-pair', assetIds: ['a', 'b'], caption: 'Left · Right' }]);

    const split = splitPhotoPair(paired, 0)!;
    expect(split).toEqual([
      { type: 'photo', assetId: 'a', caption: 'Left · Right', layout: 'contained' },
      { type: 'photo', assetId: 'b', caption: '', layout: 'contained' },
    ]);

    const grid = { type: 'photo-grid' as const, assetIds: ['1', '2', '3'], caption: '' };
    expect(reorderGridPhotos(grid, 0, 2).assetIds).toEqual(['2', '3', '1']);
  });
});

describe('AlbumLighttableModal', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('filters by favorites and day, and confirms selected assets with auto-compose options', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              assets: [
                {
                  id: 'a1',
                  type: 'IMAGE',
                  originalFileName: 'dawn.jpg',
                  fileCreatedAt: '2026-07-01T06:00:00Z',
                  captureTime: '2026-07-01T06:00:00',
                  isFavorite: true,
                  city: 'Kyoto',
                  description: 'Early light',
                },
                {
                  id: 'a2',
                  type: 'IMAGE',
                  originalFileName: 'noon.jpg',
                  fileCreatedAt: '2026-07-02T12:00:00Z',
                  captureTime: '2026-07-02T12:00:00',
                  isFavorite: false,
                  city: 'Osaka',
                },
              ],
            }),
            { status: 200 },
          ),
      ),
    );

    const onConfirm = vi.fn();
    render(
      <AlbumLighttableModal
        albumId="alb-1"
        albumName="Japan"
        onConfirm={onConfirm}
        onClose={vi.fn()}
      />,
    );

    await screen.findByRole('button', { name: /dawn\.jpg/ });
    fireEvent.click(screen.getByRole('button', { name: /Favorites \(1\)/ }));
    expect(screen.queryByRole('button', { name: /noon\.jpg/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /dawn\.jpg/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 photo' }));
    expect(onConfirm).toHaveBeenCalledWith({
      assets: [expect.objectContaining({ id: 'a1' })],
      options: expect.objectContaining({
        autoRhythm: true,
        autoChapters: true,
        autoFacts: true,
        autoMap: true,
      }),
    });
  });
});

describe('JournalEditor Wave 2 canvas, slash menu, and cover pin', () => {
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

  it('starts in Focus mode, converts a `/` slash command into a Heading, and toggles Cover on a photo', async () => {
    const ID = '3f1c9a52-8d4e-4b7a-9c1d-0e2f3a4b5c6d';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        const s = String(url);
        if (s === '/api/admin/assets/meta') {
          return new Response(JSON.stringify({ assets: {} }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            entry: {
              slug: 'wave2',
              rawMarkdown: `---\ntitle: "Wave 2"\n---\n\n\n![${ID}](View)\n`,
            },
            version: 'v1',
          }),
          { status: 200 },
        );
      }),
    );

    render(
      <NotificationProvider>
        <ConfirmProvider>
          <JournalEditor slug="wave2" onBack={() => {}} />
        </ConfirmProvider>
      </NotificationProvider>,
    );

    // Starts in Focus mode without the split preview pane
    await screen.findByRole('button', { name: 'Change photo' });
    expect(document.querySelector('.journal-editor-single')).toBeTruthy();
    expect(document.querySelector('.journal-preview-frame')).toBeNull();

    // Toggling Cover sets coverAssetId in frontmatter (visible in Raw Markdown)
    const coverBtn = screen.getByRole('button', { name: 'Cover' });
    expect(coverBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(coverBtn);
    expect(coverBtn.getAttribute('aria-pressed')).toBe('true');

    // Insert a blank paragraph at top and trigger `/heading` slash menu via Enter
    fireEvent.click(screen.getAllByRole('button', { name: 'Insert block here' })[0]);
    fireEvent.click(screen.getByRole('button', { name: '+ Text' }));
    const textField = (await screen.findByLabelText('Text')) as HTMLTextAreaElement;
    fireEvent.change(textField, { target: { value: '/head' } });
    expect(screen.getByRole('listbox', { name: 'Slash commands' })).toBeTruthy();
    fireEvent.keyDown(textField, { key: 'Enter' });

    await waitFor(() => expect(screen.getByPlaceholderText('Heading...')).toBeTruthy());

    // Switching to Preview opens split pane
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(document.querySelector('.journal-preview-frame')).toBeTruthy();
  });
});
