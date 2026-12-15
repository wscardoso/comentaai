# Backlog

Lacunas entre o painel atual e o uso real da conta. A ordem é a de dependência: conectar a Meta vem antes de listar posts, publicar sozinho e mandar direct rico.

## 1. Conectar a conta sem colar token

Hoje, em Configurações, o operador cola App ID, segredo, token de acesso, id da conta profissional e, no Facebook Login, id da Página.

Pronto quando o operador entra com Instagram Login ou Facebook Login, autoriza as permissões e o painel grava sozinho o token, os ids e o usuário. O modo demonstração continua disponível para quem ainda não ligou a conta.

## 2. Publicar no horário sozinho

Programar posts grava data, legenda e URL da imagem. A publicação só acontece quando alguém clica em Publicar agora ou Publicar vencidos.

Pronto quando um processo neste servidor publica os posts vencidos sem clique, respeitando a cota de 50 publicações da API em 24 horas, e registra sucesso ou falha no mesmo histórico.

## 3. Direct com mais do que texto

O envio para a Graph API manda só `message.text`: a resposta privada do comentário e a mensagem seguinte do portão de seguidor.

Pronto quando a automação puder incluir, na mesma API oficial, botão, resposta rápida e card com imagem, e o histórico guardar o que foi enviado.

## 4. Agente que conversa

O tipo Agente coloca as perguntas de abertura no lugar de `{perguntas}` na primeira mensagem. A única resposta de direct que o painel trata depois é a palavra SEGUINDO, para liberar o link de quem precisa seguir a conta.

Pronto quando o agente conduz as perguntas uma a uma, guarda a resposta de cada pessoa e só então envia o link. A trava de seguidor continua valendo nas automações que a exigem.

## 5. Escolher o post na conta

No alcance Um post, o id da publicação é um campo de texto.

Pronto quando, com a conta ligada, o formulário lista as publicações reais da conta e o operador escolhe uma. Colar o id continua possível.

## 6. Stories, Reels e carrossel

Publicar agora cria um container de imagem a partir de uma URL e chama `media_publish`. A automação Cupom de stories da demonstração é uma palavra-chave em posts, não um fluxo de story.

Pronto quando dá para agendar e publicar story, Reel e carrossel pela API oficial, e uma automação pode mirar comentário ou resposta nesses formatos, com os limites que a Meta impõe em cada um.

## 7. Conta para uso real

O operador tem e-mail e senha neste servidor. Os dados ficam no arquivo `data/ig`. Cada operador tem uma conta Instagram nas configurações.

Pronto quando estes quatro pontos estiverem fechados:

- Recuperar a senha sem editar o arquivo.
- Convidar outra pessoa para o mesmo painel, com papel definido.
- Ligar mais de uma conta Instagram no mesmo operador e trocar de conta no painel.
- Guardar operadores, automações e eventos fora de um único arquivo local, para o painel sobreviver a mais de um processo.
