import { describe, it, expect } from 'vitest';
import {
  buildAutoFacts,
  clusterAssetsForChapters,
  composeJournalFromAssets,
  composePhotoRhythm,
  pickBestCoverAsset,
  resolveClientMapPins,
  shuffleStoryPhotoRhythm,
  type AdminAssetMeta,
} from '../journalAutoCompose';
import { projectAdminAssetMeta } from '../admin/assetMeta';
import type { ImmichAsset } from '../immich';

const meta = (id: string, overrides: Partial<AdminAssetMeta> = {}): AdminAssetMeta => ({
  id,
  type: 'IMAGE',
  originalFileName: `${id}.jpg`,
  fileCreatedAt: '2026-06-01T10:00:00Z',
  isFavorite: false,
  ...overrides,
});

describe('pickBestCoverAsset', () => {
  it('prefers album thumbnail when landscape, otherwise scores favorites and landscape frames highest', () => {
    const assets = [
      meta('portrait', { aspectRatio: 0.67, isFavorite: true }),
      meta('thumb', { aspectRatio: 1.5 }),
      meta('fav-wide', { aspectRatio: 1.5, isFavorite: true, width: 4000 }),
    ];
    expect(pickBestCoverAsset(assets, 'thumb')).toBe('thumb');
    // Portrait album thumbnail is skipped in favor of horizontal favorite
    expect(pickBestCoverAsset(assets, 'portrait')).toBe('fav-wide');
  });
});

describe('composePhotoRhythm', () => {
  it('pairs consecutive portrait frames, grids rapid bursts, and opens on fullbleed favorite', () => {
    const assets = [
      meta('hero', { isFavorite: true, aspectRatio: 1.5 }),
      meta('p1', { aspectRatio: 0.67 }),
      meta('p2', { aspectRatio: 0.67 }),
      meta('b1', { aspectRatio: 1.5, captureTime: '2026-06-01T14:00:00Z' }),
      meta('b2', { aspectRatio: 1.5, captureTime: '2026-06-01T14:01:00Z' }),
      meta('b3', { aspectRatio: 1.5, captureTime: '2026-06-01T14:02:00Z' }),
    ];
    const blocks = composePhotoRhythm(assets, 'editorial');
    expect(blocks).toEqual([
      { type: 'photo', assetId: 'hero', layout: 'fullbleed', caption: undefined },
      { type: 'photo-pair', assetIds: ['p1', 'p2'] },
      { type: 'photo-grid', assetIds: ['b1', 'b2', 'b3'] },
    ]);
  });

  it('opts in to Immich descriptions only when requested', () => {
    const assets = [meta('a', { description: 'Dawn mist over the fjord' })];
    expect(
      composePhotoRhythm(assets, 'editorial', { useDescriptionsAsCaptions: false })[0],
    ).toMatchObject({ caption: undefined });
    expect(
      composePhotoRhythm(assets, 'editorial', { useDescriptionsAsCaptions: true })[0],
    ).toMatchObject({ caption: 'Dawn mist over the fjord' });
  });
});

describe('clusterAssetsForChapters', () => {
  it('splits multi-day trips into day/place chapters', () => {
    const assets = [
      meta('d1', { captureTime: '2026-06-01T09:00:00', city: 'Busan' }),
      meta('d1b', { captureTime: '2026-06-01T14:00:00', city: 'Busan' }),
      meta('d2', { captureTime: '2026-06-02T10:00:00', city: 'Seoul' }),
    ];
    const chapters = clusterAssetsForChapters(assets);
    expect(chapters.map((c) => c.label)).toEqual(['Day 1 · Busan', 'Day 2 · Seoul']);
    expect(chapters[0].assets.map((a) => a.id)).toEqual(['d1', 'd1b']);
    expect(chapters[1].assets.map((a) => a.id)).toEqual(['d2']);
  });
});

describe('buildAutoFacts & composeJournalFromAssets', () => {
  it('builds facts and map when metadata and GPS exist, and shuffles photo runs without touching text', () => {
    const assets = [
      meta('a', {
        captureTime: '2026-06-01T09:00:00',
        city: 'Hamburg',
        camera: 'Fujifilm X-T5',
        lens: '23mm f/1.4',
        lat: 53.55,
        lng: 9.99,
        isFavorite: true,
        aspectRatio: 1.5,
      }),
      meta('b', {
        captureTime: '2026-06-02T11:00:00',
        city: 'Kiel',
        camera: 'Fujifilm X-T5',
        lens: '23mm f/1.4',
        lat: 54.32,
        lng: 10.13,
        aspectRatio: 0.67,
      }),
      meta('c', {
        captureTime: '2026-06-02T11:05:00',
        city: 'Kiel',
        aspectRatio: 0.67,
      }),
    ];

    const facts = buildAutoFacts(assets);
    expect(facts.find((r) => r.label === 'Date')?.value).toBe('2026-06-01 – 2026-06-02');
    expect(facts.find((r) => r.label === 'Places')?.value).toBe('Hamburg → Kiel');
    expect(facts.find((r) => r.label === 'Gear')?.value).toBe('Fujifilm X-T5 · 23mm f/1.4');
    expect(facts.find((r) => r.label === 'Distance')?.value).toMatch(/^~\d+ km$/);

    const composed = composeJournalFromAssets(assets, {
      title: 'North Sea',
      mapEnabled: true,
    });
    expect(composed.frontmatter.title).toBe('North Sea');
    expect(composed.frontmatter.date).toBe('2026-06-01');
    expect(composed.frontmatter.coverAssetId).toBe('a');
    expect(composed.blocks.some((b) => b.type === 'facts')).toBe(true);
    expect(composed.blocks.filter((b) => b.type === 'heading')).toHaveLength(2);
    expect(composed.blocks.some((b) => b.type === 'photo-pair')).toBe(true);
    expect(composed.blocks[composed.blocks.length - 1]).toEqual({
      type: 'map',
      caption: 'Hamburg → Kiel',
      line: true,
      items: [{ kind: 'all-photos' }],
    });

    const shuffled = shuffleStoryPhotoRhythm(
      [
        { type: 'heading', level: 2, text: 'Keep me' },
        { type: 'photo', assetId: 'b', layout: 'contained' },
        { type: 'photo', assetId: 'c', layout: 'contained' },
        { type: 'paragraph', html: 'Story text' },
      ],
      { b: assets[1], c: assets[2] },
      'magazine',
    );
    expect(shuffled).toEqual([
      { type: 'heading', level: 2, text: 'Keep me' },
      { type: 'photo-pair', assetIds: ['b', 'c'] },
      { type: 'paragraph', html: 'Story text' },
    ]);
  });
});

describe('projectAdminAssetMeta privacy rules', () => {
  const rawAsset: ImmichAsset = {
    id: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
    type: 'IMAGE',
    originalFileName: 'p.jpg',
    originalMimeType: 'image/jpeg',
    thumbhash: null,
    fileCreatedAt: '2026-06-01T10:00:00Z',
    isTrashed: false,
    localDateTime: '2026-06-01T12:00:00',
    isFavorite: true,
    exifInfo: {
      make: 'FUJIFILM',
      model: 'X-T5',
      lensModel: 'XF23mmF1.4',
      focalLength: 23,
      fNumber: 2,
      exposureTime: '1/250',
      iso: 200,
      exifImageWidth: 4000,
      exifImageHeight: 3000,
      latitude: 53.551086,
      longitude: 9.993682,
      city: 'Hamburg',
      state: null,
      country: 'Germany',
      dateTimeOriginal: '2026-06-01T12:00:00',
      description: null,
    },
  };

  it('withholds coordinates and city according to location precision', () => {
    const hidden = projectAdminAssetMeta(rawAsset, 'hidden');
    expect(hidden.lat).toBeUndefined();
    expect(hidden.lng).toBeUndefined();
    expect(hidden.city).toBeUndefined();
    expect(hidden.country).toBeUndefined();

    const country = projectAdminAssetMeta(rawAsset, 'country');
    expect(country.lat).toBeUndefined();
    expect(country.city).toBeUndefined();
    expect(country.country).toBe('Germany');

    const exact = projectAdminAssetMeta(rawAsset, 'exact');
    // Snapped to 0.01° grid (~1 km) matching lib/journalMap.ts
    expect(exact.lat).toBe(53.55);
    expect(exact.lng).toBe(9.99);
    expect(exact.city).toBe('Hamburg');

    expect(
      resolveClientMapPins([{ kind: 'all-photos' }], [rawAsset.id], { [rawAsset.id]: exact }),
    ).toEqual([{ lat: 53.55, lng: 9.99, label: 'Hamburg, Germany' }]);
  });
});
