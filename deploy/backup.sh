#!/bin/sh
set -eu
umask 077

backup() {
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  name="comentaai-$stamp"
  tmp="/backups/.$name"
  dest="/backups/$name"
  rm -rf "$tmp"
  mkdir -p "$tmp"

  if ! pg_dump --format=custom --file="$tmp/database.dump"; then
    rm -rf "$tmp"
    echo "[backup] falha ao copiar o banco" >&2
    return 1
  fi
  if ! pg_restore --list "$tmp/database.dump" >/dev/null; then
    rm -rf "$tmp"
    echo "[backup] cópia do banco inválida" >&2
    return 1
  fi

  # Encryption keys are stored separately from backups.
  if [ -d /app/data/ig/media ]; then
    tar -czf "$tmp/media.tar.gz" -C /app/data/ig media
  else
    mkdir -p /tmp/comentaai-empty/media
    tar -czf "$tmp/media.tar.gz" -C /tmp/comentaai-empty media
  fi
  (cd "$tmp" && sha256sum database.dump media.tar.gz > SHA256SUMS)
  mv "$tmp" "$dest"

  if [ -n "${BACKUP_RCLONE_REMOTE:-}" ]; then
    if ! rclone copy "$dest" "${BACKUP_RCLONE_REMOTE%/}/$name"; then
      echo "[backup] falha ao enviar $name para o destino externo" >&2
      return 1
    fi
    touch "$dest/.uploaded"
  else
    echo "[backup] BACKUP_RCLONE_REMOTE não configurado; cópia mantida somente no servidor" >&2
  fi

  find /backups -mindepth 1 -maxdepth 1 -type d -name 'comentaai-*' \
    -mtime +"${BACKUP_RETENTION_DAYS:-14}" -exec rm -rf {} +
  echo "[backup] concluído: $name"
}

if [ "${1:-}" = "once" ]; then
  backup
  exit 0
fi

trap 'exit 0' TERM INT

while true; do
  today=$(date -u +%Y%m%d)
  if ! ls -d /backups/comentaai-"$today"T* >/dev/null 2>&1; then
    if (backup); then
      :
    else
      echo "[backup] nova tentativa em uma hora" >&2
      sleep 3600 &
      wait $!
      continue
    fi
  elif [ -n "${BACKUP_RCLONE_REMOTE:-}" ]; then
    for dir in /backups/comentaai-"$today"T*; do
      if [ -d "$dir" ] && [ ! -f "$dir/.uploaded" ]; then
        name=$(basename "$dir")
        if rclone copy "$dir" "${BACKUP_RCLONE_REMOTE%/}/$name"; then
          touch "$dir/.uploaded"
        else
          echo "[backup] falha ao reenviar $name" >&2
        fi
      fi
    done
  fi
  sleep 3600 &
  wait $!
done
