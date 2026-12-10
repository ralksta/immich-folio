'use client';

import type { ReactNode } from 'react';
import { IconCamera, IconColumns, IconFolder, IconMap, IconQuote, IconSparkles } from '../Icons';

export type SlashCommandId = 'photo-unified' | 'heading' | 'quote' | 'facts' | 'album' | 'map';

export interface SlashCommandItem {
  id: SlashCommandId;
  label: string;
  keywords: string[];
  icon: ReactNode;
}

export function filterSlashCommands(
  items: readonly SlashCommandItem[],
  query: string,
): SlashCommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...items];
  return items.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.keywords.some((kw) => kw.toLowerCase().includes(q)),
  );
}

interface SlashCommandMenuProps {
  query: string;
  activeIndex: number;
  isPage?: boolean;
  labels: {
    photo: string;
    heading: string;
    quote: string;
    facts: string;
    album: string;
    map: string;
    empty: string;
  };
  onSelect: (id: SlashCommandId) => void;
  onHover: (index: number) => void;
}

export function buildSlashCommands(
  labels: SlashCommandMenuProps['labels'],
  isPage?: boolean,
): SlashCommandItem[] {
  const list: SlashCommandItem[] = [
    {
      id: 'photo-unified',
      label: labels.photo,
      keywords: ['photo', 'foto', 'image', 'bild', 'pair', 'grid', 'paar', 'raster'],
      icon: <IconCamera size={13} />,
    },
    {
      id: 'heading',
      label: labels.heading,
      keywords: ['heading', 'überschrift', 'title', 'titel', 'h1', 'h2'],
      icon: <IconSparkles size={13} />,
    },
    {
      id: 'quote',
      label: labels.quote,
      keywords: ['quote', 'zitat', 'blockquote'],
      icon: <IconQuote size={13} />,
    },
    {
      id: 'facts',
      label: labels.facts,
      keywords: ['facts', 'fakten', 'meta', 'info'],
      icon: <IconColumns size={13} />,
    },
    {
      id: 'album',
      label: labels.album,
      keywords: ['album', 'gallery', 'galerie'],
      icon: <IconFolder size={13} />,
    },
  ];
  if (!isPage) {
    list.push({
      id: 'map',
      label: labels.map,
      keywords: ['map', 'karte', 'gps', 'route'],
      icon: <IconMap size={13} />,
    });
  }
  return list;
}

export function SlashCommandMenu({
  query,
  activeIndex,
  isPage,
  labels,
  onSelect,
  onHover,
}: SlashCommandMenuProps) {
  const all = buildSlashCommands(labels, isPage);
  const items = filterSlashCommands(all, query);
  const clamped =
    items.length > 0 ? ((activeIndex % items.length) + items.length) % items.length : 0;

  return (
    <div className="journal-slash-menu" role="listbox" aria-label="Slash commands">
      {items.length === 0 ? (
        <div className="journal-slash-empty">{labels.empty}</div>
      ) : (
        items.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={idx === clamped}
            className={`journal-slash-item${idx === clamped ? ' is-active' : ''}`}
            onMouseEnter={() => onHover(idx)}
            onMouseDown={(e) => {
              // Prevent textarea blur before executing command
              e.preventDefault();
              onSelect(item.id);
            }}
          >
            <span className="journal-slash-icon">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))
      )}
    </div>
  );
}
