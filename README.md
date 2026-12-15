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

O que ainda falta para o uso real está em [BACKLOG.md](BACKLOG.md).
