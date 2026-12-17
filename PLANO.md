# Plano de execução

Este arquivo é o contrato de construção. O [BACKLOG.md](BACKLOG.md) lista o que o produto ainda não faz. Aqui está como isso vira uma instalação própria, com conta, Meta, testes e deploy.

O nome da plataforma entra neste plano. Em Configurações, o campo é o nome da instalação. Login, aba do navegador, barra do painel e, quando houver envio, os e-mails usam esse nome. O padrão é ComentaAI. Uma instalação tem um nome só, porque a tela de entrada é compartilhada. O nome da conta do Instagram continua separado e aparece como @usuário.

## Decisões

- O aplicativo continua em Next.js. O pipeline, o casamento de palavra-chave, os templates e o cliente da Graph API em `src/lib/ig` permanecem. Essa parte já tem teste.
- A persistência de produção é PostgreSQL com Prisma, atrás da mesma interface de store que o pipeline já usa. O arquivo `data/ig/db.json` segue válido até a troca e é importado uma vez na primeira subida com `DATABASE_URL`.
- Sessão continua em cookie httpOnly assinado com HMAC. Senha continua com scrypt. Os segredos da Meta continuam cifrados com AES-256-GCM.
- E-mail sai por SMTP configurado no ambiente. Recuperação de senha e convite usam o mesmo envio.
- Publicação no horário entra por `GET` ou `POST /api/cron/publish`, com `Authorization: Bearer` e `CRON_SECRET` de pelo menos 16 caracteres. Sem o segredo, a rota responde 404. O agendador do servidor chama essa rota todo minuto. A cota de 50 publicações em 24 horas continua no pipeline.
- A Meta entra só pela API oficial. O aplicativo da instalação usa `META_APP_ID`, `META_APP_SECRET` e a URL de retorno. Cada conta do Instagram guarda o próprio token cifrado. Instagram Login e Facebook Login continuam os dois caminhos.
- Direct rico usa os tipos de mensagem que a API aceita: texto, botão, resposta rápida e card com imagem. O histórico guarda o que foi enviado.
- O agente guarda, por pessoa, a pergunta atual e as respostas. O link sai depois da última resposta. A trava de seguidor permanece nas automações que a exigem.
- A implantação é um container Node. `docker compose up` sobe o processo e guarda `data` num volume. Na fase de banco, o mesmo compose passa a subir o PostgreSQL. `/api/health` responde `{ ok: true }`.

## Etapas

### 0. Nome da plataforma

O campo de Configurações grava `platformName` da instalação e replica o valor em cada conta, para a barra e o login lerem a mesma origem. Conta nova herda o nome já escolhido.

Pronto quando salvar o nome troca a barra, a aba e as telas de entrar e criar conta.

Status: feito.

### 1. Banco, acesso e equipe

Prisma passa a ser a store. A importação lê o JSON atual, inclusive operadores, automações, eventos e segredos cifrados.

Nesta etapa entram recuperação de senha, convite com papel, mais de uma conta Instagram no mesmo operador e a troca de conta no painel. O papel de administrador é quem altera o nome da plataforma e convida gente.

Pronto quando dois processos leem e gravam o mesmo banco, um convite cria acesso sem editar arquivo, e a senha pode ser trocada por um link enviado ao e-mail.

Status: feito no código. Sem `DATABASE_URL`, o arquivo local continua. Com `DATABASE_URL`, Prisma entra e o JSON importa com `npm run db:import`. Convite, recuperação de senha, várias contas Instagram e troca de conta estão no painel. O e-mail real espera o SMTP na variável de ambiente.

### 2. Conta da Meta e escolha do post

O operador autoriza Instagram Login ou Facebook Login. O painel grava token, ids e usuário. A demonstração continua para quem não ligou a conta.

O alcance "Um post" lista as publicações da conta ligada. Colar o id continua possível.

Pronto quando uma conta de tester autoriza, recebe um comentário de teste no webhook e a automação dispara sem token colado à mão.

Status: OAuth e lista de publicações estão no código (`/api/ig/oauth/*`, `/api/ig/media`, botão em Conta, seletor em Um post). A validação com comentário real espera o app na Meta (`META_APP_ID`, `META_APP_SECRET`, URL de retorno e conta tester).

### 3. Publicar no horário

A rota de cron já publica os posts vencidos de todas as contas. Esta etapa liga o agendador de verdade no servidor e confere a cota com credencial real.

Pronto quando um post com horário passado sai sem clique no painel e o histórico mostra o id da mídia ou o erro da Meta.

Status: feito no código. Rota `/api/cron/publish`, `CRON_SELF_POLL` no processo e `npm run cron:tick`. Validação com Meta real espera credenciais e um cron externo na etapa 7.

### 4. Direct com botão, resposta rápida e card

A automação escolhe o formato. O primeiro envio do comentário e a mensagem seguinte do portão de seguidor usam o mesmo formato.

Pronto quando um comentário de teste recebe o formato escolhido e o histórico mostra esse formato.

Status: feito no código. Formulário, pipeline, Graph e histórico com `dmFormat`. Validação com mensagem real espera a conta Meta.

### 5. Agente que conversa

Cada pessoa tem um estado: pergunta atual, respostas e se o link já saiu. As perguntas de abertura deixam de ir todas na primeira mensagem.

Pronto quando uma simulação responde as perguntas em sequência e o link só aparece no fim. Em conta ligada, o mesmo fluxo usa a janela de 24 horas da Meta.

Status: feito no código. `AgentThread` + testes de sequência. Conta ligada usa a mesma janela de 24 horas da Meta.

### 6. Stories, Reels e carrossel

Agendar e publicar esses formatos pela Content Publishing API. A automação pode mirar o formato, com a regra de cada um: story não usa a mesma resposta pública de post, live só vale durante a transmissão, carrossel publica os itens juntos.

Pronto quando cada formato gera mídia real numa conta de tester e uma automação desse formato dispara.

Status: feito no código. Agendamento e publicação por `mediaKind` (imagem, carrossel, Reel, story). Publicação real e automação em story/live esperam a conta tester.

### 7. Implantação validada

Subir o container com banco, chave de cifra, segredo de sessão, segredo do cron e SMTP. O webhook da Meta aponta para a URL pública. O cron do servidor chama `/api/cron/publish` todo minuto. A suíte de testes roda antes da imagem.

Pronto quando uma pessoa nova cria conta, liga uma conta de tester, recebe um comentário real, vê o direct e o clique, e um post vencido publica sozinho.

## Integrações

- **Meta.** Graph API `v23.0`, webhook `comments` e `live_comments`, assinatura `X-Hub-Signature-256`, mensagens e publicação de mídia. App em desenvolvimento conversa com admin, desenvolvedor e tester. Conta de terceiro espera App Review. Isso é regra da Meta, não um atalho do painel.
- **E-mail.** SMTP do ambiente, usado em convite e recuperação de senha.
- **Agendador.** Qualquer cron que envie o bearer para `/api/cron/publish`.

## Testes

O que já cobre o domínio continua: pipeline, store e assinatura do webhook. Cada etapa acrescenta teste do comportamento novo antes de seguir.

- Nome: arquivo antigo sem `platformName` adota o título que já estava salvo.
- Cron: segredo ausente, curto ou diferente não autoriza. A publicação em si continua no teste do pipeline.
- Banco: a importação do JSON preserva operador, automação e segredo.
- Meta: o fluxo de autorização é testado com a resposta da Graph API substituída, e um comentário de tester valida a instalação.
- Direct rico e agente: casos do pipeline, com a simulação cobrindo a sequência.
- Publicação: imagem, carrossel, Reel e story, com a cota de 50 em 24 horas.
- Antes da imagem de produção: `npm test` e `npm run typecheck`.

## Implantação

Variáveis de produção:

- `IG_DATA_KEY`, 64 caracteres hexadecimais
- `IG_SESSION_SECRET`, no mínimo 16 caracteres
- `CRON_SECRET`, no mínimo 16 caracteres
- `CRON_SELF_POLL=1` (opcional; publica no próprio processo; preferir cron externo em produção)
- `DATABASE_URL`, a partir da etapa 1
- `META_APP_ID`, `META_APP_SECRET` e a URL de retorno, a partir da etapa 2
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, a partir da etapa 1

`docker compose up --build` sobe o painel na porta 3000 e persiste `data` no volume. `/api/health` confirma o processo.

## Quando a próxima etapa depende de acesso

A construção segue por esta ordem. Três momentos precisam de um acesso que só o dono da instalação tem:

- Na etapa 1, um SMTP de verdade para o convite e a recuperação de senha saírem da máquina.
- Na etapa 2, o app na Meta com App ID, segredo, URL de retorno e a conta como tester.
- Na etapa 7, o domínio e a máquina, ou o acesso ao registro de imagens, para a URL pública do webhook.

Até lá, a demonstração local continua o jeito de usar o painel.
