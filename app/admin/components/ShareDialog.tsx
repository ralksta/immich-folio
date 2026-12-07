'use client';

import { useEffect, useMemo, useState } from 'react';
import { clearQrLogoArea, encodeQrMatrix, qrLogoWindow, qrSvgMarkup, qrSvgPath } from '@/lib/qr';
import { useModalDialog } from '@/hooks/useModalDialog';
import { useAdminDictionary } from './AdminI18n';
import {
  IconCopy,
  IconDownload,
  IconEyeOff,
  IconGlobe,
  IconLock,
  IconQrCode,
  IconX,
} from './Icons';

export interface ShareDialogTarget {
  title: string;
  path: string;
  visibility: 'public' | 'unlisted';
  hasPassword?: boolean;
}

interface ShareDialogProps extends ShareDialogTarget {
  siteUrl?: string | null;
  onClose: () => void;
}

function downloadFileName(path: string, ext: 'svg' | 'png'): string {
  const clean = path
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${clean || 'gallery'}-qr.${ext}`;
}

export default function ShareDialog({
  title,
  path,
  visibility,
  hasPassword = false,
  siteUrl,
  onClose,
}: ShareDialogProps) {
  const dict = useAdminDictionary();
  const t = dict.pages.shareDialog;
  const cardRef = useModalDialog(onClose);
  const [copied, setCopied] = useState(false);
  const [includeFavicon, setIncludeFavicon] = useState(true);
  const [faviconDataUri, setFaviconDataUri] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/favicon')
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || !active) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (active && typeof reader.result === 'string') {
            setFaviconDataUri(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const showLogo = includeFavicon && !!faviconDataUri;

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const origin =
    siteUrl?.trim().replace(/\/+$/, '') ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  const fullUrl = `${origin}${normalizedPath}`;

  const qr = useMemo(() => {
    try {
      const raw = encodeQrMatrix(fullUrl, showLogo ? 'H' : 'M');
      const matrix = showLogo ? clearQrLogoArea(raw) : raw;
      const logo = showLogo ? qrLogoWindow(matrix.size) : null;
      return { matrix, pathD: qrSvgPath(matrix), logo };
    } catch {
      return null;
    }
  }, [fullUrl, showLogo]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked outside HTTPS/localhost; URL field stays visible.
    }
  }

  function handleDownloadSvg() {
    const svg = qrSvgMarkup(fullUrl, {
      ecc: showLogo ? 'H' : 'M',
      logoDataUri: showLogo ? (faviconDataUri ?? undefined) : undefined,
    });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadFileName(normalizedPath, 'svg');
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadPng() {
    if (!qr) return;
    const margin = 4;
    const totalModules = qr.matrix.size + margin * 2;
    const canvasSize = 1024;
    const scale = Math.floor(canvasSize / totalModules);
    const exactSize = scale * totalModules;

    const canvas = document.createElement('canvas');
    canvas.width = exactSize;
    canvas.height = exactSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, exactSize, exactSize);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < qr.matrix.size; r++) {
      for (let c = 0; c < qr.matrix.size; c++) {
        if (qr.matrix.modules[r][c]) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }

    const finishPng = () => {
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = downloadFileName(normalizedPath, 'png');
        a.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    };

    if (showLogo && qr.logo && faviconDataUri) {
      const img = new Image();
      img.onload = () => {
        const boxStart = (qr.logo!.start + margin) * scale;
        const boxSize = qr.logo!.span * scale;
        const pad = boxSize * 0.14;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(boxStart, boxStart, boxSize, boxSize);
        ctx.drawImage(img, boxStart + pad, boxStart + pad, boxSize - pad * 2, boxSize - pad * 2);
        finishPng();
      };
      img.onerror = finishPng;
      img.src = faviconDataUri;
      return;
    }

    finishPng();
  }

  const quietMargin = 4;
  const viewSize = qr ? qr.matrix.size + quietMargin * 2 : 29;

  return (
    <div className="album-drawer-overlay open" onClick={onClose}>
      <div
        className="album-drawer share-dialog"
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="album-drawer-header">
          <h3 id="share-dialog-title">
            <IconQrCode size={18} /> {t.title(title)}
          </h3>
          <button
            type="button"
            className="admin-btn-icon"
            onClick={onClose}
            title={dict.common.close}
            aria-label={dict.common.close}
          >
            <IconX size={14} />
          </button>
        </div>

        <div className="share-dialog-body">
          <div className="share-badges">
            {visibility === 'unlisted' ? (
              <span className="share-badge share-badge--unlisted">
                <IconEyeOff size={12} /> {t.statusUnlisted}
              </span>
            ) : (
              <span className="share-badge">
                <IconGlobe size={12} /> {t.statusPublic}
              </span>
            )}
            {hasPassword && (
              <span className="share-badge share-badge--locked">
                <IconLock size={12} /> {t.statusPassword}
              </span>
            )}
          </div>

          {qr && (
            <div className="share-qr-frame">
              <svg
                role="img"
                aria-label={t.qrAlt(title)}
                viewBox={`${-quietMargin} ${-quietMargin} ${viewSize} ${viewSize}`}
                width={200}
                height={200}
                shapeRendering="crispEdges"
              >
                <rect
                  x={-quietMargin}
                  y={-quietMargin}
                  width={viewSize}
                  height={viewSize}
                  fill="#ffffff"
                />
                <path d={qr.pathD} fill="#000000" />
                {qr.logo && faviconDataUri && (
                  <>
                    <rect
                      x={qr.logo.start}
                      y={qr.logo.start}
                      width={qr.logo.span}
                      height={qr.logo.span}
                      rx={qr.logo.span * 0.18}
                      fill="#ffffff"
                    />
                    <image
                      href={faviconDataUri}
                      x={qr.logo.start + qr.logo.span * 0.14}
                      y={qr.logo.start + qr.logo.span * 0.14}
                      width={qr.logo.span * 0.72}
                      height={qr.logo.span * 0.72}
                      preserveAspectRatio="xMidYMid meet"
                    />
                  </>
                )}
              </svg>
            </div>
          )}

          {faviconDataUri && (
            <label className="share-favicon-toggle">
              <input
                type="checkbox"
                checked={includeFavicon}
                onChange={(e) => setIncludeFavicon(e.target.checked)}
              />
              <span>{t.includeFavicon}</span>
            </label>
          )}

          <div className="share-url-row">
            <input
              type="text"
              readOnly
              value={fullUrl}
              aria-label={t.urlLabel}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              className="admin-btn admin-btn-primary admin-btn-sm"
              onClick={handleCopy}
            >
              <IconCopy size={14} /> {copied ? t.copied : t.copyLink}
            </button>
          </div>

          {hasPassword && <p className="share-hint">{t.passwordNote}</p>}
          {!siteUrl && <p className="share-hint">{t.localhostHint}</p>}

          <div className="share-actions">
            <button
              type="button"
              className="admin-btn admin-btn-secondary admin-btn-sm"
              onClick={handleDownloadSvg}
            >
              <IconDownload size={14} /> {t.downloadSvg}
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-secondary admin-btn-sm"
              onClick={handleDownloadPng}
            >
              <IconDownload size={14} /> {t.downloadPng}
            </button>
            <a
              href={`${normalizedPath}?fresh=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="admin-btn admin-btn-ghost admin-btn-sm"
            >
              {t.openLink} ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
