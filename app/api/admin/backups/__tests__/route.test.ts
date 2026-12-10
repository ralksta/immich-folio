import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  enabled: true,
  authed: true,
  yamlBackups: new Map<string, string[]>([
    ['gallery.yaml', ['gallery.yaml.2026-05-31T17-30-00-000Z.bak']],
    ['settings.yaml', ['settings.yaml.2026-05-31T17-31-00-000Z.pre-restore.bak']],
    ['about.md', []],
    ['privacy.md', []],
  ]),
  journalBackups: [
    { filename: 'trip.md.2026-05-31T18-00-00-000Z.deleted.bak', slug: 'trip', kind: 'deleted' },
  ],
  pageBackups: [
    { filename: 'imprint.md.2026-05-31T19-00-00-000Z.bak', slug: 'imprint', kind: 'save' },
  ],
}));

vi.mock('@/lib/admin/auth', () => ({
  isAdminEnabled: () => mocks.enabled,
  isAdminAuthenticated: async () => mocks.authed,
}));

vi.mock('@/lib/admin/yaml-service', () => ({
  listBackups: vi.fn(async (target: string) => mocks.yamlBackups.get(target) ?? []),
  restoreBackup: vi.fn(async () => {}),
}));

vi.mock('@/lib/admin/journal-service', () => ({
  listJournalBackups: vi.fn(async () => mocks.journalBackups),
  restoreJournalBackup: vi.fn(async () => 'trip'),
}));

vi.mock('@/lib/admin/pages-service', () => ({
  listPageBackups: vi.fn(async () => mocks.pageBackups),
  restorePageBackup: vi.fn(async () => 'imprint'),
}));

vi.mock('@/lib/config', () => ({
  invalidateConfigCache: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

import { GET, POST } from '../route';
import { restoreBackup } from '@/lib/admin/yaml-service';
import { restoreJournalBackup } from '@/lib/admin/journal-service';
import { restorePageBackup } from '@/lib/admin/pages-service';
import { invalidateConfigCache } from '@/lib/config';
import { revalidatePath } from 'next/cache';

function post(body: unknown) {
  return POST(
    new Request('http://localhost/api/admin/backups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

describe('/api/admin/backups', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.enabled = true;
    mocks.authed = true;
  });

  it('guards GET and POST behind admin auth', async () => {
    mocks.authed = false;
    expect((await GET()).status).toBe(401);
    expect((await post({ backupFilename: 'gallery.yaml.2026.bak' })).status).toBe(401);

    mocks.enabled = false;
    expect((await GET()).status).toBe(403);
  });

  it('lists all backup groups with parsed ISO timestamps and metadata', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.backups.gallery[0]).toEqual({
      filename: 'gallery.yaml.2026-05-31T17-30-00-000Z.bak',
      target: 'gallery',
      timestamp: '2026-05-31T17:30:00.000Z',
      isPreRestore: false,
    });
    expect(data.backups.settings[0].isPreRestore).toBe(true);
    expect(data.backups.journal[0]).toMatchObject({
      target: 'journal',
      slug: 'trip',
      isDeleted: true,
    });
    expect(data.backups.pages[0]).toMatchObject({
      target: 'pages',
      slug: 'imprint',
      isDeleted: false,
    });
  });

  it('rejects missing, traversal, and non-.bak filenames on POST', async () => {
    for (const bad of [
      {},
      { backupFilename: '../etc/passwd.bak' },
      { backupFilename: 'sub/file.bak' },
      { backupFilename: 'sub\\file.bak' },
      { backupFilename: 'gallery.yaml' },
    ]) {
      const res = await post(bad);
      expect(res.status).toBe(400);
    }
  });

  it('restores yaml, journal, and page backups and invalidates caches', async () => {
    expect((await post({ backupFilename: 'gallery.yaml.2026.bak' })).status).toBe(200);
    expect(restoreBackup).toHaveBeenCalledWith('gallery.yaml.2026.bak');

    expect((await post({ backupFilename: 'trip.md.2026.bak', target: 'journal' })).status).toBe(
      200,
    );
    expect(restoreJournalBackup).toHaveBeenCalledWith('trip.md.2026.bak');

    expect((await post({ backupFilename: 'imprint.md.2026.bak', target: 'pages' })).status).toBe(
      200,
    );
    expect(restorePageBackup).toHaveBeenCalledWith('imprint.md.2026.bak');

    expect(invalidateConfigCache).toHaveBeenCalledTimes(3);
    expect(revalidatePath).toHaveBeenCalledTimes(3);
  });
});
