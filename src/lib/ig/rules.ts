export const RULES: { title: string; paragraphs: string[] }[] = [
  {
    title: 'O que este painel faz',
    paragraphs: [
      'Quando alguém comenta uma palavra-chave numa publicação da conta profissional, o painel envia uma resposta privada (o direct) pela API oficial e, no mesmo comentário, publica uma resposta pública.',
      'Só entra chamada para graph.facebook.com ou graph.instagram.com. Não há scraper, cookie de sessão nem automação fora dos termos da Meta.',
    ],
  },
  {
    title: 'Resposta privada',
    paragraphs: [
      'O envio é POST /{id}/messages com recipient.comment_id e message.text. Com login pelo Facebook e uma Página ligada, o id é o da Página. Com Instagram Login, ou sem Página, o id é o da conta profissional.',
      'A Meta permite uma única mensagem privada por comentário. Ela precisa sair em até 7 dias depois do comentário em post, reel, story ou anúncio. Em live, a resposta privada só vale durante a transmissão.',
      'Essa mensagem aparece na caixa de entrada se a pessoa segue a conta, e em Pedidos de mensagem se não segue. O texto da Meta inclui, junto da sua mensagem, um link para a publicação comentada.',
      'Comentar de novo o mesmo comentário não dispara outro direct: o painel grava o id do comentário e ignora a repetição, inclusive quando a Meta reenvia o webhook.',
    ],
  },
  {
    title: 'Janela de 24 horas',
    paragraphs: [
      'A resposta privada não abre a janela de conversa. A Meta só deixa mandar mensagens seguintes depois que a pessoa responde, e só por 24 horas a partir dessa resposta.',
      'Por isso o link vai na primeira mensagem quando a automação não exige seguidor. Se exige, a primeira mensagem pede para a pessoa seguir e responder SEGUINDO. O link sai nessa resposta, já dentro da janela, e só se a API confirmar o seguidor.',
    ],
  },
  {
    title: 'Só seguidores',
    paragraphs: [
      'O campo is_user_follow_business existe na User Profile API, mas a Meta só libera o perfil depois que a pessoa manda mensagem, toca num ice breaker ou no menu persistente. Um comentário sozinho devolve erro de consentimento.',
      'Consentimento ausente não significa que a pessoa não segue. O painel trata isso como desconhecido: manda o pedido de confirmação e segura o link. Se a API disser que não segue, não manda direct nem resposta pública.',
      'No modo demonstração você escolhe segue, não segue ou desconhecido ao simular o comentário. A palavra SEGUINDO na simulação confirma o envio do link, sem chamar a Meta.',
    ],
  },
  {
    title: 'Resposta pública',
    paragraphs: [
      'A resposta no comentário é POST /{comment-id}/replies com o campo message. Ela usa instagram_manage_comments (Facebook Login) ou instagram_business_manage_comments (Instagram Login).',
      'Comentário em vídeo ao vivo não aceita essa resposta pública. Resposta a comentário oculto também não. A resposta da própria conta é ignorada para a automação não responder a si mesma.',
    ],
  },
  {
    title: 'Limites',
    paragraphs: [
      'A Graph API devolve X-App-Usage e X-Business-Use-Case-Usage e responde 429, ou os códigos 4, 17 e 613, quando a conta estoura a taxa. O painel não tenta contornar isso: a falha fica no histórico daquele comentário e o mesmo comentário não é reenviado, porque a Meta pode ter aceitado a mensagem mesmo com a resposta atrasada.',
      'A Content Publishing API limita a conta a 50 publicações feitas pela API numa janela móvel de 24 horas. O agendador deste painel recusa passar desse número com base no que ele mesmo publicou.',
      'App em modo de desenvolvimento só recebe webhook e só conversa com contas que são admin, desenvolvedor ou tester do app. Conta de terceiros exige App Review e acesso avançado das permissões.',
    ],
  },
  {
    title: 'O que configurar na Meta',
    paragraphs: [
      'Conta profissional (comercial ou de criador) ligada a uma Página do Facebook, se você for usar o Facebook Login. App na Meta com webhook apontando para a URL desta instalação, campo comments (e live_comments, se for responder live).',
      'Permissões do Facebook Login: instagram_basic, instagram_manage_comments, instagram_manage_messages e pages_read_engagement. Se a pessoa recebeu papel na Página pelo Gerenciador de Negócios, a Meta também pede ads_management e ads_read. O token é um token de Página de alguém que pode a tarefa de mensagens.',
      'No Instagram Login o host é graph.instagram.com e as permissões são instagram_business_basic e instagram_business_manage_comments, mais a permissão de mensagens para o direct. O segredo do app assina o webhook (X-Hub-Signature-256). Sem o segredo o painel recusa o POST.',
    ],
  },
];
