import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Política de Privacidade',
  robots: { index: true, follow: true },
};

export default function PrivacidadePage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-[#1c1915]">
      <p className="text-sm tracking-[0.15em] text-[#6f675c] uppercase">
        ComentaAI
      </p>
      <h1 className="font-display mt-2 text-4xl">Política de Privacidade</h1>
      <p className="mt-4 text-sm text-[#5e564c]">
        Última atualização: 17 de dezembro de 2026. Operado pela Digitall Force.
      </p>

      <div className="mt-8 space-y-5 text-sm leading-7 text-[#3f3a34]">
        <p>
          O ComentaAI é um painel que conecta contas profissionais do Instagram
          à Graph API oficial da Meta para automatizar respostas a comentários
          (direct e resposta pública) e agendar publicações.
        </p>
        <h2 className="text-lg font-medium text-[#1c1915]">
          Dados que tratamos
        </h2>
        <p>
          Conta do operador (nome, e-mail, senha cifrada), tokens de acesso da
          Meta cifrados neste servidor, identificadores da Página e da conta
          Instagram, comentários recebidos via webhook, mensagens necessárias
          ao fluxo (ex.: confirmação de seguidor), e métricas de disparo, DM e
          clique nos links gerados pelo painel.
        </p>
        <h2 className="text-lg font-medium text-[#1c1915]">Finalidade</h2>
        <p>
          Prestação do serviço contratado: processar comentários, enviar
          mensagens autorizadas, publicar conteúdo agendado e mostrar
          resultados ao operador. Não vendemos dados pessoais a terceiros.
        </p>
        <h2 className="text-lg font-medium text-[#1c1915]">Base e Meta</h2>
        <p>
          O acesso a dados do Instagram/Facebook ocorre apenas com autorização
          OAuth do titular da conta e conforme as políticas da plataforma Meta.
          Você pode revogar o acesso nas configurações da Meta a qualquer
          momento.
        </p>
        <h2 className="text-lg font-medium text-[#1c1915]">Retenção</h2>
        <p>
          Mantemos os dados enquanto a instalação e a conta do operador
          existirem, ou até solicitação de exclusão. Logs técnicos podem ser
          guardados por prazo curto para segurança e diagnóstico.
        </p>
        <h2 className="text-lg font-medium text-[#1c1915]">Contato</h2>
        <p>
          Para dúvidas ou exclusão de dados relacionados a esta instalação,
          fale com o administrador da Digitall Force responsável pelo painel.
        </p>
      </div>
    </main>
  );
}
