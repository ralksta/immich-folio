import { JournalStudio } from '../components/journal/JournalStudio';
import { getConfig } from '@/lib/config';
import { isUuid } from '@/lib/uuid';

export default async function AdminJournalPage({
  searchParams,
}: {
  searchParams?: Promise<{ fromAlbum?: string }>;
}) {
  const config = getConfig();
  const resolved = await searchParams;
  const fromAlbum = resolved?.fromAlbum;
  const initialAlbumId = fromAlbum && isUuid(fromAlbum) ? fromAlbum : undefined;
  return (
    <JournalStudio
      mapEnabled={config.map}
      mapTiles={config.mapTiles}
      initialAlbumId={initialAlbumId}
    />
  );
}
