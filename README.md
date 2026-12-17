# ComentaAI

Painel em português para transformar comentário do Instagram em direct e resposta pública, pela API oficial da Meta.

O cadastro do operador fica em `/cadastro`. O painel fica em `/`. Sem credenciais da Meta, a conta abre em modo demonstração com automações de exemplo.

## Rodar

```bash
npm install
npm run dev
```

Abra [http://localhost:3000/cadastro](http://localhost:3000/cadastro), crie uma conta e use **Simular comentário** no painel. `QUERO` no post de exemplo `17890000000000001` dispara o guia (só seguidores). `CUPOM` está desligada.

## Credenciais

Em **Configurações**, cole o App Secret e o token de acesso. Eles ficam cifrados em `data/ig`, que não entra no git. A URL do webhook é `/api/ig/webhook`. O clique rastreado passa por `/api/ig/c/{codigo}` e redireciona para o link da automação.

Variáveis opcionais estão em `.env.example`.

O que ainda falta para o uso real está em [BACKLOG.md](BACKLOG.md). A ordem de construção, as decisões e a implantação estão em [PLANO.md](PLANO.md).

## Produção (etapa 1)

Sem `DATABASE_URL`, o painel usa `data/ig/db.json`. Com Postgres:

```bash
# sobe o banco do compose (quando o Docker estiver disponível)
docker compose up -d db
set DATABASE_URL=postgresql://comentaai:comentaai@localhost:5432/comentaai
npm run db:push
npm run db:import
npm run dev
```

Recuperação de senha: `/esqueci-senha`. Convite: `/equipe` (administrador). Várias contas Instagram: `/conta`. Sem SMTP, o link do e-mail aparece no log do servidor.

## Cron de publicação

Com `CRON_SECRET` (mínimo 16 caracteres), o servidor aceita:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/publish
# ou
npm run cron:tick
```

Em desenvolvimento, `CRON_SELF_POLL=1` faz o processo Next publicar vencidos a cada minuto (ou `CRON_POLL_MS`). Em produção, preferir um cron externo chamando a rota.
