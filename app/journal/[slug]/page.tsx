import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import type { Metadata } from 'next';
import { readJournalEntryForRequest, listJournalEntriesForRequest } from '@/lib/journal.server';
import { findFirstPhotoAssetId, findFirstAlbumRef, type ParsedJournal } from '@/lib/journal';
import { buildEssayPayload } from '@/app/[...path]/essayPayload';
import { isAdminAuthenticated } from '@/lib/admin/auth';
import { isAuthenticated, isAuthenticatedWithPassword } from '@/lib/auth';
import { journalNeighbours } from '@/lib/journalNav';
import { getConfig } from '@/lib/config';
import { imageUrl } from '@/lib/urls';
import { immich } from '@/lib/immich';
import { EssayView } from '@/app/[...path]/EssayView';
import { JournalNav } from '@/components/JournalNav';
import { JournalReadingProgress } from '@/components/JournalReadingProgress';
import PasswordGate from '@/components/PasswordGate';
import { BackLink } from '@/components/BackLink';
import { getServerDictionary } from '@/lib/i18n/server';
import '../journal.css';

export const dynamic = 'force-dynamic';

interface JournalDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: JournalDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const entry = await readJournalEntryForRequest(slug);
  const t = getServerDictionary();
  // Nothing to describe: the requested slug is not echoed, and `robots: null`
  // drops the layout's `index, follow`, which would contradict the noindex
  // Next adds to the 404 below.
  if (!entry) return { title: t.journal.notFound, robots: null };

  const { frontmatter } = entry.parsed;

  // generateMetadata runs unconditionally, ahead of the page body's own
  // draft/password gate below — without this check a draft's or a locked
  // entry's real title, subtitle and cover image reached the <head> of a
  // 200 response no authentication was ever asked for (GHSA-fvgv-97g3-wjr7).
  const isAuthedAdmin = await isAdminAuthenticated();
  // A draft is a 404 for everyone but an admin; describe it as one.
  if (frontmatter.draft && !isAuthedAdmin) return { title: t.journal.notFound, robots: null };
  const cookieStore = await cookies();
  const blocked =
    !!frontmatter.password &&
    !isAuthenticatedWithPassword(
      slug,
      frontmatter.password,
      (name) => cookieStore.get(name)?.value,
      'journal',
    );

  const title = blocked ? t.journal.title : frontmatter.title || slug;
  const description = blocked
    ? t.journal.subtitle
    : frontmatter.subtitle || t.journal.entryDescription;

  let coverId = !blocked ? frontmatter.coverAssetId : undefined;
  if (!blocked && !coverId) {
    coverId = findFirstPhotoAssetId(entry.parsed.blocks);
    if (!coverId) {
      const firstAlbum = findFirstAlbumRef(entry.parsed.blocks);
      if (firstAlbum) {
        try {
          const rawAssets = await immich.getAlbumAssetsRaw(firstAlbum.albumId);
          coverId = rawAssets[firstAlbum.skip ?? 0]?.id;
        } catch {
          // ignore
        }
      }
    }
  }

  // The cover's asset for its edit marker (#831); the page body asks for the
  // same one, from the same cache.
  const coverAsset = coverId ? await immich.getAssetInfo(coverId).catch(() => null) : null;
  const ogImages = coverId ? [{ url: imageUrl(coverAsset ?? coverId, 'preview') }] : [];

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: ogImages,
    },
  };
}

export default async function JournalDetailPage({ params }: JournalDetailPageProps) {
  const { slug } = await params;
  const entry = await readJournalEntryForRequest(slug);

  if (!entry) {
    notFound();
  }

  const { frontmatter, blocks: authoredBlocks } = entry.parsed;
  const isAuthedAdmin = await isAdminAuthenticated();

  // If draft, only visible to authenticated admin
  if (frontmatter.draft && !isAuthedAdmin) {
    notFound();
  }

  // Password protection check
  if (frontmatter.password) {
    const cookieStore = await cookies();
    if (
      !isAuthenticatedWithPassword(
        slug,
        frontmatter.password,
        (name) => cookieStore.get(name)?.value,
        'journal',
      )
    ) {
      // The generic journal title, like generateMetadata above: the index and
      // the prev/next links hide a locked entry by name, so its gate must not
      // print that name either (GHSA-fvgv-97g3-wjr7).
      return (
        <PasswordGate slug={slug} title={getServerDictionary().journal.title} type="journal" />
      );
    }
  }

  // Prev/next through the other entries a visitor may actually see (#591) —
  // mirrors AlbumNav's rule (#483) of drawing neighbours from the surrounding
  // list rather than a separate order of its own. A draft or a
  // password-protected entry the visitor has not unlocked must not appear
  // here even by name, the same rule the index and this entry's own gate
  // already enforce (GHSA-fvgv-97g3-wjr7).
  const journalCookies = await cookies();
  const allEntries = await listJournalEntriesForRequest();
  const visibleEntries = isAuthedAdmin
    ? allEntries
    : allEntries.filter((e) => {
        if (e.frontmatter.draft) return false;
        if (!e.frontmatter.password) return true;
        return isAuthenticated(e.slug, (name) => journalCookies.get(name)?.value, 'journal');
      });
  const baseNav = journalNeighbours(
    visibleEntries.map((e) => ({ slug: e.slug, title: e.frontmatter.title || e.slug })),
    slug,
  );

  const resolveNavCoverUrl = async (href?: string): Promise<string | undefined> => {
    if (!href) return undefined;
    const targetSlug = href.replace(/^\/journal\//, '');
    const target = visibleEntries.find((e) => e.slug === targetSlug);
    if (!target) return undefined;

    let coverId = target.frontmatter.coverAssetId || target.fallbackCoverAssetId;
    if (!coverId && target.firstAlbumId) {
      try {
        const rawAssets = await immich.getAlbumAssetsRaw(target.firstAlbumId);
        coverId = rawAssets[target.firstAlbumSkip ?? 0]?.id;
      } catch {
        // ignore failed album fetch
      }
    }
    if (!coverId) return undefined;
    const asset = await immich.getAssetInfo(coverId).catch(() => null);
    return imageUrl(asset ?? coverId, 'thumbnail');
  };

  const [prevCoverUrl, nextCoverUrl] = await Promise.all([
    resolveNavCoverUrl(baseNav.prev?.href),
    resolveNavCoverUrl(baseNav.next?.href),
  ]);

  const nav = {
    ...(baseNav.prev
      ? { prev: { ...baseNav.prev, ...(prevCoverUrl ? { coverUrl: prevCoverUrl } : {}) } }
      : {}),
    ...(baseNav.next
      ? { next: { ...baseNav.next, ...(nextCoverUrl ? { coverUrl: nextCoverUrl } : {}) } }
      : {}),
  };

  const config = getConfig();
  const { essay, images, coverToken } = await buildEssayPayload(authoredBlocks, {
    logTag: 'journal',
    slug,
    allowMap: true,
    coverAssetId: frontmatter.coverAssetId,
  });

  const essayForClient: ParsedJournal = {
    ...essay,
    // Named fields, not a spread of `frontmatter`: EssayView reads only
    // title, subtitle, coverAssetId, author and date, but a spread put the
    // stored password — plaintext or a scrypt hash — into every visitor's
    // RSC payload the moment they unlocked the entry once (GHSA-fvgv-97g3-wjr7).
    frontmatter: {
      title: frontmatter.title,
      subtitle: frontmatter.subtitle,
      author: frontmatter.author,
      date: frontmatter.date,
      coverAssetId: coverToken,
    },
  };

  return (
    <div style={{ paddingTop: '2rem' }}>
      <JournalReadingProgress />
      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 1.5rem 1rem' }}>
        <BackLink href="/journal" label={getServerDictionary().common.backToJournal} />
        {/* Only an admin gets this far with a draft. The index marks it; the
            entry itself looked published, which is exactly what a draft
            preview must not look like. */}
        {frontmatter.draft && (
          <span className="journal-card__draft-badge" style={{ marginLeft: '1rem' }}>
            {getServerDictionary().journal.draft}
          </span>
        )}
      </div>
      <EssayView
        essay={essayForClient}
        assets={images}
        title={frontmatter.title}
        subtitle={frontmatter.subtitle}
        watermark={config.watermark}
        {...(essayForClient.blocks.some((b) => b.type === 'map')
          ? { mapTiles: config.mapTiles }
          : {})}
      />
      <div className="journal-endmark" aria-hidden="true">
        <span className="journal-endmark__rule" />
        <span className="journal-endmark__dot" />
        <span className="journal-endmark__rule" />
      </div>
      <JournalNav {...nav} />
    </div>
  );
}
