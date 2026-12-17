# Backlog

Lacunas entre o painel atual e o uso real da conta. A execução, as decisões e a implantação estão em [PLANO.md](PLANO.md).

O nome da plataforma faz parte desse plano. O campo em Configurações é o nome da instalação: login, aba do navegador e barra do painel. O padrão é ComentaAI.

## 1. Conectar a conta sem colar token

Feito no código: OAuth em Conta (`/api/ig/oauth/*`). Falta validar com o app da Meta e uma conta tester.

## 2. Publicar no horário sozinho

Feito no código: `/api/cron/publish`, `CRON_SELF_POLL` e `npm run cron:tick`. Falta validar com Meta real e cron do servidor na instalação.

## 3. Direct com mais do que texto

Feito no código: texto, botão, resposta rápida e card no formulário e no pipeline. O histórico guarda o formato. Falta validar com mensagem real na conta Meta.

## 4. Agente que conversa

Feito no código: perguntas uma a uma, `AgentThread` e link só no fim. Falta validar na janela de 24 horas com conta ligada.

## 5. Escolher o post na conta

Feito no código: com a conta ligada, o formulário lista as publicações via `/api/ig/media`. Colar o id continua possível.

## 6. Stories, Reels e carrossel

Feito no código: agendar e publicar imagem, carrossel, Reel e story. Falta validar com mídia real e o alcance por formato (story/live) na conta tester.

## 7. Conta para uso real

Feito no código da etapa 1: recuperação de senha, convite com papel, várias contas Instagram, troca de conta e PostgreSQL via `DATABASE_URL`. O arquivo local continua quando o Postgres não está ligado. Falta o SMTP e o banco de produção na instalação real.
