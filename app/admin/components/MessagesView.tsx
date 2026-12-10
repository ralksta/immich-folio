'use client';

/**
 * The contact form inbox at /admin/messages (#702). Messages live in
 * content/messages/ (lib/contact.ts); replying happens in the owner's own
 * mail client through a mailto: link, since Folio sends no mail.
 */

import { useState } from 'react';
import Link from 'next/link';
import * as Icons from './Icons';
import { reportIfSessionExpired } from './sessionExpiry';
import { useAdminFetch } from './useAdminFetch';
import AdminLoadState from './AdminLoadState';
import type { ContactMessage } from '@/lib/contact';
import { useNotify } from './Notifications';
import PageHeader from './PageHeader';
import { useConfirm } from './ConfirmDialog';
import { rich, useAdminDictionary } from './AdminI18n';
import type { AdminDictionary } from '@/lib/i18n/admin';

interface InboxData {
  enabled: boolean;
  notifyConfigured: boolean;
  retentionDays: number;
  messages: ContactMessage[];
}

function replyHref(m: ContactMessage, t: AdminDictionary['visitors']['messages']): string {
  const subject = encodeURIComponent(t.replySubject);
  const quoted = m.message
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');
  const body = encodeURIComponent(`\n\n${t.replyQuote(m.name)}\n${quoted}`);
  // Encoded so a ? or & in the address cannot start the query, with the @
  // put back: not every mail client decodes %40 in the address part.
  const to = encodeURIComponent(m.email).replace(/%40/g, '@');
  return `mailto:${to}?subject=${subject}&body=${body}`;
}

export default function MessagesView() {
  const v = useAdminDictionary().visitors;
  const t = v.messages;
  const confirm = useConfirm();
  const notify = useNotify();
  const inbox = useAdminFetch<InboxData>('/api/admin/messages');
  const data = inbox.data;
  const [open, setOpen] = useState<string | null>(null);

  async function markRead(m: ContactMessage, read: boolean) {
    const res = await fetch('/api/admin/messages', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: m.id, read }),
    });
    if (!res.ok) {
      reportIfSessionExpired(res);
      return;
    }
    inbox.mutate((d) => ({
      ...d,
      messages: d.messages.map((x) => (x.id === m.id ? { ...x, read } : x)),
    }));
  }

  function toggle(m: ContactMessage) {
    const opening = open !== m.id;
    setOpen(opening ? m.id : null);
    if (opening && !m.read) markRead(m, true);
  }

  async function remove(m: ContactMessage) {
    const ok = await confirm({
      title: t.deleteTitle(m.name),
      message: t.deleteMessage,
      confirmLabel: t.delete,
      danger: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/messages?id=${encodeURIComponent(m.id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      if (!reportIfSessionExpired(res)) notify('error', t.deleteFailed(res.status));
      return;
    }
    inbox.mutate((d) => ({ ...d, messages: d.messages.filter((x) => x.id !== m.id) }));
  }

  if (!data || inbox.error) {
    return (
      <AdminLoadState
        loading={inbox.loading}
        error={inbox.error}
        onRetry={inbox.reload}
        hasData={!!data}
      />
    );
  }

  const unread = data.messages.filter((m) => !m.read).length;

  return (
    <div className="messages-view">
      <PageHeader
        kicker={v.kicker}
        title={
          <>
            {t.title}
            {unread > 0 && <span className="messages-count">{t.unread(unread)}</span>}
          </>
        }
        description={t.description(data.retentionDays)}
        actions={
          <button className="admin-btn admin-btn-ghost admin-btn-sm" onClick={inbox.reload}>
            <Icons.IconRefresh size={14} /> {v.refresh}
          </button>
        }
      />

      {!data.enabled && (
        <div className="messages-notice">
          {rich(t.formOff, {
            link: <Link href="/admin/settings/legal">{t.formOffLink}</Link>,
          })}
        </div>
      )}
      {data.enabled && !data.notifyConfigured && (
        <div className="messages-notice">
          {rich(t.noNotify, {
            link: <Link href="/admin/settings/legal">{t.noNotifyLink}</Link>,
          })}
        </div>
      )}

      {data.messages.length === 0 ? (
        <div className="analytics-panel messages-empty admin-empty-state">
          <div
            className="admin-empty-state__visual admin-empty-state__visual--messages"
            aria-hidden="true"
          />
          <p className="analytics-empty">{t.empty}</p>
        </div>
      ) : (
        <ul className="messages-list">
          {data.messages.map((m) => {
            const expanded = open === m.id;
            return (
              <li
                key={m.id}
                className={`messages-item${m.read ? '' : ' messages-item--unread'}${expanded ? ' messages-item--open' : ''}`}
              >
                <button
                  type="button"
                  className="messages-summary"
                  onClick={() => toggle(m)}
                  aria-expanded={expanded}
                >
                  <span className="messages-dot" aria-hidden="true" />
                  <span className="messages-from">
                    {m.name}
                    {!m.read && <span className="sr-only">{t.unreadMarker}</span>}
                  </span>
                  <span className="messages-preview">{m.message.slice(0, 120)}</span>
                  <time className="messages-date" dateTime={m.receivedAt}>
                    {new Date(m.receivedAt).toLocaleString()}
                  </time>
                </button>
                {expanded && (
                  <div className="messages-body">
                    <p className="messages-meta">
                      {m.name} &lt;{m.email}&gt;
                    </p>
                    <p className="messages-text">{m.message}</p>
                    <div className="messages-actions">
                      <a
                        className="admin-btn admin-btn-primary admin-btn-sm"
                        href={replyHref(m, t)}
                      >
                        {t.reply}
                      </a>
                      <button
                        type="button"
                        className="admin-btn admin-btn-ghost admin-btn-sm"
                        onClick={() => markRead(m, false)}
                      >
                        {t.markUnread}
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn-ghost admin-btn-sm"
                        onClick={() => remove(m)}
                      >
                        <Icons.IconTrash size={14} /> {t.delete}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
