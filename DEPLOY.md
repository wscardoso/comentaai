# Publicação na Hostinger

Domínio: `https://comentaai.digitallforcelabs.cloud`. O VPS confirmado é `72.60.147.135`. Use uma única instância do aplicativo, porque as sessões do WhatsApp ficam conectadas nesse processo.

## Publicação pelo Coolify

O VPS já usa o Coolify (`https://coolify.digitallforcelabs.cloud`), que gerencia os domínios e o HTTPS.

1. Disponibilize a versão atual do código no GitHub.
2. Crie um projeto **ComentaAI** no Coolify e uma aplicação a partir do repositório, usando o build **Docker Compose**.
3. Defina o arquivo Compose como `/docker-compose.coolify.yml`.
4. Preencha as variáveis de ambiente no Coolify. Use a chave atual de `data/ig/data.key` em `IG_DATA_KEY`.
5. Associe `https://comentaai.digitallforcelabs.cloud` ao serviço `app`, na porta `3000`.
6. Faça a migração dos dados antes de liberar o acesso público, para que ninguém crie o primeiro administrador em uma instalação vazia. No Coolify, `COMENTAAI_INITIAL_DATA` pode receber os dados iniciais compactados com gzip e cifrados com AES-256-GCM usando `IG_DATA_KEY`. O valor é codificado em base64url e contém, nesta ordem, o IV (12 bytes), a tag (16 bytes) e o conteúdo cifrado. O aplicativo importa esses dados antes de iniciar somente quando o banco está vazio e preserva os dados existentes nas inicializações seguintes. Após a migração, remova essa variável.
7. Para backup externo, defina `BACKUP_RCLONE_REMOTE` e `BACKUP_RCLONE_CONFIG_BASE64`, com o conteúdo do `rclone.conf` codificado em Base64.

As seções seguintes descrevem a instalação direta no servidor, com Caddy.

## 1. Preparar o servidor

Instale Docker e Docker Compose no VPS Linux. Antes de iniciar, verifique se outros serviços usam as portas 80 e 443:

```sh
sudo ss -ltnp '( sport = :80 or sport = :443 )'
```

Transfira o projeto para o servidor. Crie `.env.production` a partir de `deploy/env.production.example` e restrinja o acesso:

```sh
cp deploy/env.production.example .env.production
chmod 600 .env.production
```

Gere senhas e segredos com `openssl rand -hex 32`. Use apenas hexadecimal em `POSTGRES_PASSWORD`, para que a senha funcione dentro da URL do banco.

Para migrar dados existentes, copie o conteúdo atual de `data/ig/data.key` para `IG_DATA_KEY`. Guarde uma cópia das chaves em local seguro, separado dos backups. Configure SMTP para convites e recuperação de senha.

## 2. Backup externo

Configure um destino com `rclone` e salve a configuração em `deploy/rclone/rclone.conf`, com permissão restrita. Defina `BACKUP_RCLONE_REMOTE`, por exemplo `remoto:comentaai`.

O serviço `backup` cria uma cópia diária do PostgreSQL e das mídias e a envia para esse destino. Sem destino externo, mantém apenas cópias locais e registra um aviso. Configure também a retenção no armazenamento externo.

## 3. Iniciar e migrar

Desative o processamento local e o túnel antes de ativar a produção, para evitar publicações duplicadas. Faça backup local de `data/ig`.

```sh
docker compose --env-file .env.production up -d --build db app
```

Copie o arquivo local para o contêiner e importe:

```sh
docker compose --env-file .env.production cp db.json app:/tmp/db.json
docker compose --env-file .env.production exec app npm run db:import -- /tmp/db.json
docker compose --env-file .env.production exec app rm /tmp/db.json
```

Se houver mídias locais, copie o conteúdo de `data/ig/media` para `/app/data/ig/media` no contêiner.

Reinicie o aplicativo para carregar os dados e inicie os demais serviços:

```sh
docker compose --env-file .env.production restart app
docker compose --env-file .env.production up -d --build
```

Se as portas 80 e 443 já estiverem ocupadas, preserve o proxy existente e encaminhe o domínio para `127.0.0.1:3000`:

```sh
docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.external-proxy.yml up -d --build
```

Nesse caso, permita uploads de até 110 MB no proxy existente.

## 4. Configurar a Meta

- Redirecionamento OAuth: `https://comentaai.digitallforcelabs.cloud/api/ig/oauth/callback`
- Webhook: `https://comentaai.digitallforcelabs.cloud/api/ig/webhook`, com o valor de `META_WEBHOOK_VERIFY_TOKEN`
- Política de privacidade: `https://comentaai.digitallforcelabs.cloud/privacidade`
- Exclusão de dados: `https://comentaai.digitallforcelabs.cloud/exclusao-de-dados`

Depois, conecte novamente pelo Facebook para autorizar publicações e importar as contas.

## 5. Operação

- Saúde: `https://comentaai.digitallforcelabs.cloud/api/health`
- O serviço `cron` executa a publicação do Instagram e do WhatsApp a cada minuto.
- Após o primeiro administrador, novos usuários entram por convite.
- Antes de atualizar a aplicação, crie um backup manual:

```sh
docker compose --env-file .env.production exec backup sh /opt/comentaai/backup.sh once
docker compose --env-file .env.production exec backup ls /backups
```

Para restaurar, use a mesma `IG_DATA_KEY` da época do backup. Se a cópia estiver apenas no destino externo, traga-a para `/backups` com `rclone`.

```sh
sh deploy/restore.sh comentaai-AAAAMMDDTHHMMSSZ --confirm
```

Teste a restauração em um ambiente separado antes de depender dos backups.
