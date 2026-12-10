/**
 * Admin API: batch metadata projection for a list of asset UUIDs, feeding the
 * Journal Studio's Auto-Facts, Rhythm Shuffle, and live map preview.
 */

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin/withAdmin';
import { getConfig } from '@/lib/config';
import { immich } from '@/lib/immich';
import { assetLocationPrecision } from '@/lib/assetLocation';
import { projectAdminAssetMeta } from '@/lib/admin/assetMeta';
import type { AdminAssetMeta } from '@/lib/journalAutoCompose';

const BodySchema = z.object({
  ids: z.array(z.string().uuid()).max(100),
});

export const POST = withAdmin(async (request: Request) => {
  const config = getConfig();
  if (config.needsCredentials) {
    return NextResponse.json({ error: 'Immich not configured' }, { status: 503 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid asset IDs' }, { status: 400 });
  }

  const uniqueIds = Array.from(new Set(parsed.data.ids.map((id) => id.toLowerCase())));
  const entries = await Promise.all(
    uniqueIds.map(async (id): Promise<[string, AdminAssetMeta] | null> => {
      try {
        const [asset, precision] = await Promise.all([
          immich.getAssetInfo(id),
          assetLocationPrecision(id),
        ]);
        if (!asset) return null;
        return [id, projectAdminAssetMeta(asset, precision)];
      } catch {
        return null;
      }
    }),
  );

  const assets: Record<string, AdminAssetMeta> = {};
  for (const entry of entries) {
    if (entry) assets[entry[0]] = entry[1];
  }

  return NextResponse.json({ assets });
});
