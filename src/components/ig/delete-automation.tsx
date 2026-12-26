'use client';

import { deleteAutomation } from '@/app/actions';

export function DeleteAutomation({ id }: { id: string }) {
  return (
    <form
      action={deleteAutomation}
      onSubmit={(event) => {
        if (
          !confirm(
            'Apagar esta automação? O histórico de comentários fica guardado.'
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className="text-sm text-[#B91C1C] underline-offset-2 hover:underline">
        Apagar
      </button>
    </form>
  );
}
