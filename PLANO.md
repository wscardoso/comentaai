# Plano de execução

Este arquivo é o contrato de construção. O [BACKLOG.md](BACKLOG.md) lista o que o produto ainda não faz. Aqui está como isso vira uma instalação própria, com conta, Meta, testes e deploy.

O nome da plataforma entra neste plano. Em Configurações, o campo é o nome da instalação. Login, aba do navegador, barra do painel e, quando houver envio, os e-mails usam esse nome. O padrão é ComentaAI. Uma instalação tem um nome só, porque a tela de entrada é compartilhada. O nome da conta do Instagram continua separado e aparece como @usuário.

As etapas 0 a 6, 8 a 11 e 13 a 16 estão no código. A etapa 7, implantação validada, continua pendente e pode andar em paralelo. A etapa 12, número WhatsApp real, está no código e espera o pareamento do número de teste.

## Decisões

- O aplicativo continua em Next.js. O pipeline, o casamento de palavra-chave, os templates e o cliente da Graph API em `src/lib/ig` permanecem. Essa parte já tem teste.
- A persistência de produção é PostgreSQL com Prisma, atrás da mesma interface de store que o pipeline já usa. O arquivo `data/ig/db.json` segue válido até a troca e é importado uma vez na primeira subida com `DATABASE_URL`.
- Sessão continua em cookie httpOnly assinado com HMAC. Senha continua com scrypt. Os segredos da Meta continuam cifrados com AES-256-GCM.
- E-mail sai por SMTP configurado no ambiente. Recuperação de senha e convite usam o mesmo envio.
- Publicação no horário entra por `GET` ou `POST /api/cron/publish`, com `Authorization: Bearer` e `CRON_SECRET` de pelo menos 16 caracteres. Sem o segredo, a rota responde 404. O agendador do servidor chama essa rota todo minuto. A cota de 50 publicações em 24 horas continua no pipeline.
- O Instagram entra só pela API oficial. O aplicativo da instalação usa `META_APP_ID`, `META_APP_SECRET` e a URL de retorno. Cada conta do Instagram guarda o próprio token cifrado. Instagram Login e Facebook Login continuam os dois caminhos.
- Direct rico usa os tipos de mensagem que a API aceita: texto, botão, resposta rápida e card com imagem. O histórico guarda o que foi enviado.
- O agente guarda, por pessoa, a pergunta atual e as respostas. O link sai depois da última resposta. A trava de seguidor permanece nas automações que a exigem.
- A implantação é um container Node. `docker compose up` sobe o processo e guarda `data` num volume. Na fase de banco, o mesmo compose passa a subir o PostgreSQL. `/api/health` responde `{ ok: true }`.

### Produto único

- O ComentaAI cobre o lançamento brasileiro num painel só: captura no Instagram, nutrição em grupo nativo do WhatsApp, atendimento da equipe e operação de agência.
- ManyChat, SendFlow e Chatwoot não entram como dependência. O inbox segue o desenho do Chatwoot: conversa, atribuição, nota e etiqueta.
- Nutrição no Instagram é um uso completo. A automação pode terminar no direct, sem lançamento e sem grupo.
- Lançamento é opcional. Quando existe, reusa a captura do Instagram e encaminha para a fila de grupos.
- Grupo de lançamento é grupo nativo do WhatsApp. A capacidade é configurável por lançamento. O teto oficial de 8 pessoas não serve para essa operação e fica fora do produto.
- O módulo de grupos usa número vinculado. A sessão fica cifrada. Esse motor não se mistura com o pipeline do Instagram.
- Clique no convite mede interesse. Entrada no grupo, quando o número estiver ligado, mede presença.

### Workspace e acesso

- A unidade de isolamento é o workspace. Um workspace pode representar uma empresa com vários clientes ou clínicas, como Digitall Force e DigiOdonto. Cada cliente ou clínica corresponde a uma conta do Instagram dentro do workspace. A troca de workspace mantém os dados isolados.
- Uma instalação tem vários workspaces. Um operador pode pertencer a mais de um, com papel diferente em cada um.
- Não há senha separada de super admin. O login continua e-mail e senha. O primeiro operador da instalação é o admin da instalação.
- O admin da instalação orquestra workspaces: cria cliente, vê métricas, entra em qualquer workspace e define o dono.
- Papéis do workspace: dono, gestor, atendente e leitura. Dono de um workspace não enxerga outro, salvo membership ou admin da instalação.
- O convite coloca a pessoa no workspace. Deixa de criar operação paralela com sandbox próprio.
- `operatorId` permanece como autoria. O isolamento passa a ser `workspaceId`.

### Direção visual

A paleta atual — fundo creme, sidebar marrom, card claro, destaque terracota e título em Playfair — sai. O painel passa a ser dashboard de operação: denso, sóbrio, uma família tipográfica.

- Estilo: Swiss / minimal, dashboard denso.
- Tipo: Plus Jakarta Sans em todo o produto. Número tabular nas métricas.
- Fundo `#F4F6F8`, superfície `#FFFFFF`, texto `#111827`, texto secundário `#4B5563`, linha `#E5E7EB`.
- Sidebar `#0F172A`. Ação `#0F766E`. Ok `#047857`. Alerta `#B45309`. Erro `#B91C1C`.
- Status nunca depende só de cor: o texto do estado aparece ao lado.
- Lista de workspaces é tabela, não grade de cards. Card fica para o alerta que pede ação.
- Sem eyebrow em caixa alta, sem sombra decorativa, sem grade de cards iguais.
- Login, painel, inbox e orquestração usam a mesma base. A troca visual vale para o produto inteiro, na etapa 8.

## Estrutura

```text
Instalação
 └── Workspace
      ├── Membros e papéis
      ├── Contas Instagram
      ├── Números WhatsApp
      ├── Pessoas
      ├── Inbox
      └── Lançamentos
           ├── Captura
           ├── Fila de grupos
           ├── Nutrição
           └── Resultados
```

Destino da automação:

- `instagram`: nutrição só no direct
- `launch`: entra num lançamento e recebe o link estável do grupo aberto

Sidebar, quando o módulo existir: Painel, Lançamentos, Automações, Grupos, Conversas, Pessoas, Conteúdo, Resultados, Equipe, Configurações. Regras do Instagram e perguntas de abertura saem da lista principal.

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

Status: pendente. Pode andar em paralelo com as etapas 8 em diante.

### 8. Workspace, orquestração e visual

Criar `Workspace` e `WorkspaceMember`. Migrar cada operador atual para um workspace próprio, com papel de dono. Contas Instagram passam a pertencer ao workspace.

O primeiro operador continua admin da instalação. Nasce a tela de workspaces, só para esse admin: lista, criação, dono, abertura e métricas. Quem pertence a um único workspace cai direto nele.

A sessão passa a guardar operador, workspace e conta Instagram. O convite entra no workspace atual.

Nesta etapa entra a direção visual nova em login, painel e orquestração.

Métricas da instalação, nesta etapa: workspaces ativos, membros, contas Instagram ligadas, contas em demonstração, contas sem token, última atividade. Filtro de 7 dias, 30 dias e período livre. Busca por cliente.

A linha do workspace mostra nome, dono, estado, Instagram, membros e última atividade. Colunas de pessoas, lançamento, grupo e inbox entram quando o módulo existir, sem mudar o lugar da tela.

Pronto quando o admin da instalação vê a lista com esses números, dois operadores no mesmo workspace veem a mesma conta Instagram, um operador em dois workspaces não mistura os dados, e o painel já usa a paleta e a tipografia novas.

Status: feito no código. Cada operador antigo virou dono de um workspace. A sessão guarda operador, workspace e conta. O convite entra no workspace atual. A tela `/workspaces` é só do admin da instalação. Login e painel usam Plus Jakarta Sans e a paleta nova.

### 9. Pessoas

Cada comentário, resposta do agente e clique cria ou atualiza um `Contact` no workspace. A ficha mostra a linha do tempo.

A automação de Instagram continua funcionando igual. A pessoa passa a existir mesmo quando não há lançamento.

A tela de workspaces ganha a coluna e o total de pessoas.

Pronto quando um comentário real ou simulado aparece em Pessoas, com o mesmo evento do histórico da automação.

Status: feito no código. Um comentário simulado abriu a ficha com o mesmo evento do histórico.

### 10. Navegação

A sidebar passa a ser: Painel, Lançamentos, Automações, Grupos, Conversas, Pessoas, Conteúdo, Resultados, Equipe, Configurações.

Regras do Instagram e perguntas de abertura saem da lista principal e ficam em Configurações e na automação. Nova automação vira ação da lista.

Itens ainda sem módulo, como Grupos e Conversas, só aparecem quando a etapa correspondente existir.

Pronto quando a nutrição só no Instagram continua acessível em até dois cliques, e o visual novo permanece.

Status: feito no código. A sidebar ficou em grupos: Instalação, Operação, Instagram, Lançamento, Atendimento e Workspace. Conteúdo abre em um clique. Perguntas de abertura abrem em dois, a partir de Automações.

### 11. Lançamento com fila manual

Criar `Launch`, `LaunchGroup` e `LaunchEntry`.

O lançamento tem nome, conta Instagram, capacidade do grupo, margem antes de lotar e link estável `/g/{slug}`.

Os grupos entram com nome, link de convite e capacidade. O clique no link estável manda a pessoa para o grupo aberto. Quando o grupo atinge o limite, fecha e o próximo assume. Sem próximo, o painel segura e avisa.

A automação pode apontar para um lançamento. O direct entrega o link estável, não um convite solto. A automação sem lançamento continua entregando o link antigo.

A tela de workspaces ganha lançamentos ativos.

Pronto quando a capacidade 3, com dois grupos cadastrados, manda as três primeiras pessoas ao grupo 1 e a quarta ao grupo 2.

Status: feito no código. A fila manual e o link `/g/{slug}` passaram no teste e no painel.

### 12. Número vinculado e lotação real

Conectar o número que administra os grupos de cada conta do Instagram. Cada conta pode ter seu próprio número. Guardar a sessão cifrada, no mesmo padrão dos segredos atuais. Contas sem lançamento podem apenas cadastrar o telefone para enviar um link direto pelo Instagram. O painel ignora conversas individuais do WhatsApp.

O painel lê a ocupação real do grupo, detecta entrada e saída, e pode criar o próximo grupo quando a fila pedir.

Clique deixa de ser a única medida. A ficha da pessoa registra se ela entrou no grupo.

A tela de workspaces ganha número ligado ou desconectado, e o alerta de sessão caída.

Pronto quando um grupo de teste lota de verdade, o painel marca cheio e o link estável passa a entregar o próximo convite. Sem número conectado, a fila manual da etapa 11 continua válida.

Status: feito no código. Sem número conectado, a fila manual da etapa 11 continua. Com número ligado, a lotação vem da ocupação real e a ficha registra a entrada. O pareamento do número de teste ainda precisa ser confirmado no celular.

### 13. Nutrição no grupo

Programar conteúdo do lançamento para os grupos abertos: texto, imagem, áudio, vídeo, arquivo. Reusar o cron atual, em rota irmã de `/api/cron/publish`, com o mesmo tipo de segredo.

A nutrição do Instagram, posts e directs, não passa por essa fila.

Pronto quando um conteúdo com horário vencido sai nos grupos abertos do lançamento e o histórico mostra envio ou erro.

Status: feito no código. Sem número vinculado, o envio local registra o histórico. A rota `/api/cron/nurture` usa o mesmo segredo do cron.

### 14. Inbox

Conversas 1:1 do Instagram, ligadas à pessoa. Depois, conversa 1:1 do WhatsApp, se o número vinculado receber mensagem direta.

A equipe atribui, responde, deixa nota interna e etiqueta. A janela de 24 horas do Instagram continua visível.

A tela de workspaces ganha conversas abertas.

Pronto quando uma resposta real do direct aparece em Conversas, na pessoa certa, e o atendente responde sem abrir o Instagram.

Status: feito no código. O direct entra na conversa da pessoa e a equipe responde pelo painel. A validação com mensagem real da Meta continua na instalação.

### 15. Resultados do workspace

O painel e Resultados passam a mostrar funil: comentário, direct, resposta, clique, entrada no grupo.

Há recorte por lançamento e visão do workspace. A nutrição só no Instagram continua com os números atuais, agora ligados à pessoa.

A tela de workspaces soma comentários, directs, cliques e entradas em grupo no período filtrado.

Pronto quando o mesmo comentário aparece no histórico, na ficha e no funil, sem divergência de contagem.

Status: feito no código. Painel e Resultados mostram o funil; a orquestração soma comentários, directs, cliques e entradas.

### 16. Isolamento e papéis

Teste de tenant: workspace A não lê lançamento, grupo, pessoa nem conversa do workspace B.

Atendente não cria lançamento nem conecta número. Leitura não responde inbox. Dono de um workspace pode ser atendente em outro. Só o admin da instalação abre a orquestração.

Pronto quando esses casos passam no teste e no painel.

Status: feito no código. O teste de tenant e papéis passou. No painel, o workspace ativo não abre lançamento, pessoa nem conversa do outro; atendente não cria lançamento nem conecta conta; leitura não responde inbox; dono de um workspace pode ser atendente em outro; só o admin da instalação abre a orquestração.

## Tela de workspaces

Só o admin da instalação entra. É a orquestração, não o painel do cliente.

Faixa da instalação, no período filtrado:

- workspaces ativos
- pessoas na base
- contas Instagram ligadas
- números WhatsApp ligados
- lançamentos em andamento
- conversas abertas
- alertas: token vencido, número desconectado, fila de grupo vazia, webhook falhou

Linha de cada workspace:

- nome do cliente e dono
- estado: ativo, pausado, implantação
- Instagram: ligado, demonstração ou sem token
- WhatsApp: ligado ou desconectado
- pessoas
- lançamentos ativos
- comentários e directs no período
- cliques
- entradas em grupo, quando o módulo existir
- última atividade
- alerta principal, se houver

Receita, MRR e margem ficam de fora enquanto o produto não cobrar por workspace.

Na etapa 8 a tela mostra o que já existe. As outras colunas entram com o módulo correspondente.

## Dados novos

- `Workspace`, `WorkspaceMember`
- `Contact`, `ContactEvent`
- `Launch`, `LaunchGroup`, `LaunchEntry`
- `WaAccount`, sessão cifrada
- `Conversation`, `Message`, `Note`

`Account` deixa de ser só do operador e passa a ser do workspace.

## Integrações

- **Meta.** Graph API `v23.0`, webhook `comments` e `live_comments`, assinatura `X-Hub-Signature-256`, mensagens e publicação de mídia. App em desenvolvimento conversa com admin, desenvolvedor e tester. Conta de terceiro espera App Review. Isso é regra da Meta, não um atalho do painel.
- **WhatsApp de grupo.** Número vinculado do workspace, a partir da etapa 12. Sessão cifrada. Sem número, o lançamento segue com fila manual.
- **E-mail.** SMTP do ambiente, usado em convite e recuperação de senha.
- **Agendador.** Qualquer cron que envie o bearer para `/api/cron/publish`. A nutrição de grupo usa rota irmã, com o mesmo tipo de segredo.

## Testes

O que já cobre o domínio continua: pipeline, store e assinatura do webhook. Cada etapa acrescenta teste do comportamento novo antes de seguir.

- Nome: arquivo antigo sem `platformName` adota o título que já estava salvo.
- Cron: segredo ausente, curto ou diferente não autoriza. A publicação em si continua no teste do pipeline.
- Banco: a importação do JSON preserva operador, automação e segredo.
- Meta: o fluxo de autorização é testado com a resposta da Graph API substituída, e um comentário de tester valida a instalação.
- Direct rico e agente: casos do pipeline, com a simulação cobrindo a sequência.
- Publicação: imagem, carrossel, Reel e story, com a cota de 50 em 24 horas.
- Workspace: operador antigo vira dono de um workspace, com as mesmas contas e automações.
- Convite: membro novo entra no workspace e vê a conta compartilhada.
- Orquestração: só o admin da instalação abre a tela e vê os totais; membro de um workspace não vê outro.
- Isolamento: leitura cruzada entre workspaces falha.
- Pessoa: comentário repetido não duplica contato.
- Instagram puro: automação sem lançamento entrega o link de sempre.
- Fila: capacidade, margem, próximo grupo, fila vazia.
- Clique do link estável grava `LaunchEntry`.
- Número desconectado: lançamento manual segue; lotação real fica indisponível.
- Cron de grupo: segredo ausente não autoriza.
- Inbox: mensagem entra na conversa da pessoa do workspace certo.
- Antes da imagem de produção, e ao fim de cada etapa nova: `npm test` e `npm run typecheck`.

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

A construção segue por esta ordem. Estes momentos precisam de um acesso que só o dono da instalação tem:

- Na etapa 1, um SMTP de verdade para o convite e a recuperação de senha saírem da máquina.
- Na etapa 2, o app na Meta com App ID, segredo, URL de retorno e a conta como tester.
- Na etapa 7, o domínio e a máquina, ou o acesso ao registro de imagens, para a URL pública do webhook.
- Na etapa 8, o SMTP continua necessário para o convite de workspace.
- Na etapa 12, um número de WhatsApp de teste para ligar a sessão e ler a lotação real.

Até lá, a demonstração local continua o jeito de usar o painel.

## Várias contas e produção

- Conectar pelo Facebook lista as contas profissionais disponíveis. O operador escolhe as contas e distribui entre os workspaces em que tem permissão.
- Remover uma conta sem dados exclui o registro. Remover uma conta com histórico apaga as credenciais, desconecta o WhatsApp e arquiva o histórico.
- Conteúdo agenda a mesma publicação para uma ou várias contas do workspace, com upload de mídia ou URL.
- A instalação de produção usa Docker Compose, PostgreSQL e Caddy em `https://comentaai.digitallforcelabs.cloud`. O procedimento está em [DEPLOY.md](DEPLOY.md).

## Critério do produto único

- Dá para nutrir só no Instagram, sem criar lançamento.
- Dá para rodar um lançamento com fila de grupos e capacidade configurável.
- Duas pessoas no mesmo workspace operam o mesmo lançamento.
- A agência troca de cliente sem ver o outro.
- O admin da instalação orquestra workspaces e vê as métricas da instalação.
- A pessoa é uma só, do comentário ao grupo e ao inbox.
- O pipeline oficial do Instagram continua passando nos testes atuais.
