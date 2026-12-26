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

## 8. Workspace, orquestração e visual

Feito no código da etapa 8: workspace por empresa com vários clientes, convite no workspace atual, sessão com workspace, tela de orquestração com métricas e a paleta nova. Falta validar convite com SMTP na instalação real.

## 9. Pessoas

Feito no código: comentário, resposta e clique criam ou atualizam a pessoa do workspace. A ficha mostra a linha do tempo e a orquestração soma as pessoas.

## 10. Navegação

Feito no código: a sidebar agrupa Instalação, Operação, Instagram, Lançamento, Atendimento e Workspace. Regras e perguntas saíram da lista principal. Nova automação ficou na lista de automações.

## 11. Lançamento com fila manual

Feito no código: lançamento, capacidade, margem, grupos com convite e link estável `/g/{slug}`. Sem próximo grupo, a fila segura e o painel avisa.

## 12. Número vinculado e lotação real

Feito no código: pareamento por código, sessão cifrada, ocupação real, entrada e saída na ficha. Sem número, a fila manual continua. Falta confirmar o pareamento do número de teste no celular.

## 13. Nutrição no grupo

Feito no código: conteúdo programado para os grupos abertos, histórico de envio ou erro, e cron irmão em `/api/cron/nurture`. Sem número vinculado, o envio fica registrado no painel.

## 14. Inbox

Feito no código: conversas 1:1 do Instagram ligadas à pessoa, resposta, atribuição, nota, etiqueta e janela de 24 horas. Falta validar com mensagem real da conta Meta.

## 15. Resultados do workspace

Feito no código: funil de comentário, direct, resposta, clique e entrada em grupo, com recorte por lançamento e soma na orquestração.

## 16. Isolamento e papéis

Feito no código: teste de tenant e papéis de dono, gestor, atendente e leitura. Só o admin da instalação abre a orquestração.

## 17. Várias contas, WhatsApp por clínica e produção

Feito no código: importação de várias contas do Instagram entre workspaces, remoção e movimentação de contas, agendamento para várias contas com upload, WhatsApp por conta e infraestrutura em Docker. Falta publicar no VPS da Hostinger, configurar SMTP e backup externo, cadastrar o domínio fixo na Meta e validar o fluxo em produção. Ver [DEPLOY.md](DEPLOY.md).
