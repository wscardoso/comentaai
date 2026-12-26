#!/bin/sh
# Executado no host, na raiz do projeto:
# sh deploy/restore.sh comentaai-AAAAMMDDTHHMMSSZ --confirm
set -eu

name="${1:-}"
case "$name" in
  comentaai-*) ;;
  *) echo "Informe o nome do backup, por exemplo comentaai-20261226T030000Z" >&2; exit 1 ;;
esac
case "$name" in
  */*|*..*) echo "Nome de backup inválido" >&2; exit 1 ;;
esac
if [ "${2:-}" != "--confirm" ]; then
  echo "A restauração substitui o banco e as mídias atuais. Repita com --confirm." >&2
  exit 1
fi

compose() {
  docker compose --env-file .env.production "$@"
}

compose exec -T backup sh -c "cd /backups/$name && sha256sum -c SHA256SUMS"

echo "Criando backup do estado atual antes de restaurar..."
compose stop cron app
compose exec -T backup sh /opt/comentaai/backup.sh once

compose exec -T backup sh -c "cat /backups/$name/database.dump" |
  compose exec -T db pg_restore -U comentaai -d comentaai --clean --if-exists --no-owner --exit-on-error --single-transaction

compose run --rm --no-deps -T --entrypoint sh \
  -v comentaai_comentaai-backups:/backups:ro \
  app -c "mkdir -p /app/data/ig && tar -xzf /backups/$name/media.tar.gz -C /app/data/ig"

compose up -d
echo "Restauração concluída."
