#!/bin/sh
set -eu
umask 077
mkdir -p /tmp/rclone
if [ -n "${BACKUP_RCLONE_CONFIG_BASE64:-}" ]; then
  printf '%s' "$BACKUP_RCLONE_CONFIG_BASE64" | base64 -d > /tmp/rclone/rclone.conf
fi
export RCLONE_CONFIG=/tmp/rclone/rclone.conf
exec /bin/sh /opt/comentaai/backup.sh "$@"
