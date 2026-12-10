#!/bin/sh
set -e
# Ensure the content directory is writable by the nextjs user (UID 1001).
# Supports running directly as non-root (--user 1001:1001) when permissions
# are already set, or starting as root to fix bind-mount permissions once.

if [ "$(id -u)" != "0" ]; then
  exec node server.js
fi

# Fix ownership only when nextjs cannot write to /app/content yet (avoid
# traversing symlinks or running chown unnecessarily on every startup).
if [ -d /app/content ] && ! su-exec nextjs:nodejs test -w /app/content; then
  chown -hR nextjs:nodejs /app/content 2>/dev/null || true
fi

# Drop UID and GID privileges and run the app as nextjs:nodejs
exec su-exec nextjs:nodejs node server.js
