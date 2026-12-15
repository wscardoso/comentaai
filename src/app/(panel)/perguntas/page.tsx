import { Notice, PageHead } from '@/components/ig/shell';
import { getStore } from '@/lib/ig/store';

import { addQuestion, deleteQuestion, toggleQuestion } from '../../actions';
import { requirePanel } from '../../server';

export default async function PerguntasPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const query = await searchParams;
  const { operator } = await requirePanel();
  const questions = getStore()
    .read((db) => db.questions)
    .filter((item) => item.operatorId === operator.id)
    .sort((a, b) => a.position - b.position);

  return (
    <div>
      <PageHead
        title="Perguntas de abertura"
        text="Entram na mensagem das automações do tipo Agente, no lugar de {perguntas}. Ligar ou apagar aqui muda o próximo direct, não os que já saíram."
      />
      <Notice erro={query.erro} />
      <ul className="space-y-3">
        {questions.map((question, index) => (
          <li
            key={question.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e4dccf] bg-[#fffdf8] px-4 py-3"
          >
            <p
              className={question.enabled ? '' : 'text-[#8a7d6e] line-through'}
            >
              {index + 1}. {question.prompt}
            </p>
            <div className="flex gap-3 text-sm">
              <form action={toggleQuestion}>
                <input type="hidden" name="id" value={question.id} />
                <button className="underline-offset-2 hover:underline">
                  {question.enabled ? 'Desligar' : 'Ligar'}
                </button>
              </form>
              <form action={deleteQuestion}>
                <input type="hidden" name="id" value={question.id} />
                <button className="text-[#8a3b2b] underline-offset-2 hover:underline">
                  Apagar
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
      <form
        action={addQuestion}
        className="mt-6 flex flex-col gap-3 sm:flex-row"
      >
        <input
          name="prompt"
          required
          placeholder="Nova pergunta"
          className="w-full rounded-xl border border-[#e4dccf] bg-white px-3 py-2 text-sm text-[#1c1915]"
        />
        <button className="rounded-full bg-[#1c1915] px-5 py-2 text-sm text-[#f6f1e8]">
          Adicionar
        </button>
      </form>
    </div>
  );
}
