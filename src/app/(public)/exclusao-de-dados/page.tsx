import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Exclusão de dados',
  robots: { index: true, follow: true },
};

export default function ExclusaoDeDadosPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-[#111827]">
      <p className="text-sm tracking-[0.15em] text-[#4B5563] uppercase">
        ComentaAI
      </p>
      <h1 className="mt-2 text-4xl">Exclusão de dados</h1>
      <div className="mt-8 space-y-5 text-sm leading-7">
        <p>
          Para desconectar uma conta do Instagram, entre no ComentaAI, abra a
          página de contas do Instagram e use a opção de remover conta. As
          credenciais dessa conta e a sessão do WhatsApp vinculado são apagadas.
        </p>
        <p>
          Contas com histórico são arquivadas para preservar os registros do
          workspace. Para excluir definitivamente esses registros, sua conta de
          operador ou dados pessoais, solicite a exclusão ao administrador da
          Digitall Force responsável pelo painel.
        </p>
        <p>
          Você também pode revogar o acesso do ComentaAI nas configurações de
          integrações comerciais do Facebook ou do Instagram.
        </p>
        <Link href="/privacidade" className="text-[#0F766E] underline">
          Política de Privacidade
        </Link>
      </div>
    </main>
  );
}
