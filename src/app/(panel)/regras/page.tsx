import { PageHead } from '@/components/ig/shell';
import { RULES } from '@/lib/ig/rules';

export default function RegrasPage() {
  return (
    <div>
      <PageHead
        title="Regras do Instagram"
        text="Limites da API oficial que este painel respeita. A fonte é a documentação da Meta para resposta privada, moderação de comentários e perfil do usuário."
      />
      <div className="space-y-4">
        {RULES.map((section) => (
          <section
            key={section.title}
            className="rounded-2xl border border-[#e4dccf] bg-[#fffdf8] p-5"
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
