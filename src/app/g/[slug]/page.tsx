import { contactFromTracking } from '@/lib/ig/contact';
import { enterLaunch } from '@/lib/ig/launch';
import { getStore } from '@/lib/ig/store';
import { isHttpUrl } from '@/lib/ig/templates';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function GrupoEstavelPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const result = await getStore().transaction((db) => {
    const person = query.c ? contactFromTracking(db, query.c) : null;
    return enterLaunch(db, {
      slug,
      now: new Date().toISOString(),
      contactId: person?.id ?? null,
      igsid: person?.igsid ?? null,
    });
  });
  if (!result) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#F4F6F8] px-4 text-[#111827]">
        <p>Este lançamento não está disponível.</p>
      </main>
    );
  }
  if (result.held || !result.inviteUrl || !isHttpUrl(result.inviteUrl)) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#F4F6F8] px-4 text-[#111827]">
        <div className="max-w-md rounded-lg border border-[#E5E7EB] bg-white p-6">
          <h1 className="text-xl font-semibold">{result.launch.name}</h1>
          <p className="mt-2 text-sm text-[#4B5563]">
            O grupo deste lançamento está sendo preparado. Volte em instantes.
          </p>
        </div>
      </main>
    );
  }
  redirect(result.inviteUrl);
}
