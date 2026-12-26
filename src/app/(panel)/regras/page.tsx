import Link from 'next/link';

import { PageHead } from '@/components/ig/shell';
import { RULES } from '@/lib/ig/rules';

export default function RegrasPage() {
  return (
    <div>
      <p className="mb-4 text-sm">
        <Link
          href="/configuracoes"
          className="text-[#0F766E] underline-offset-2 hover:underline"
        >
          Voltar para Configurações
        </Link>
      </p>
      <PageHead
        title="Regras do Instagram"
        text="Limites da API oficial que este painel respeita. A fonte é a documentação da Meta para resposta privada, moderação de comentários e perfil do usuário."
      />
      <div className="space-y-4">
        {RULES.map((section) => (
          <section
            key={section.title}
            className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5"
          >
            <h3 className="text-lg">{section.title}</h3>
            {section.paragraphs.map((paragraph) => (
              <p
                key={paragraph}
                className="mt-2 text-sm leading-6 text-[#3f382f]"
              >
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
