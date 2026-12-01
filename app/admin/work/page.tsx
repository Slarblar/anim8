import Link from 'next/link';
import { AdminWorkBank } from '@/components/admin/AdminWorkBank';
import { AdminCreditLogos } from '@/components/admin/AdminCreditLogos';
import { getCreditLogos } from '@/lib/credit-logos';

export const dynamic = 'force-dynamic';

export default async function AdminWorkPage({ searchParams }: { searchParams?: { tab?: string | string[] } }) {
  const credits = searchParams?.tab === 'credits';
  const tabClass = (active: boolean) => `border-b-2 px-3 py-3 text-sm font-semibold transition ${active ? 'border-brand-cyan text-white' : 'border-transparent text-text-muted hover:text-white'}`;
  return (
    <div className="space-y-6">
      <nav aria-label="Work bank sections" className="flex flex-wrap gap-2 border-b border-white/10">
        <Link href="/admin/work" aria-current={!credits ? 'page' : undefined} className={tabClass(!credits)}>Portfolio &amp; globe</Link>
        <Link href="/admin/work?tab=credits" aria-current={credits ? 'page' : undefined} className={tabClass(credits)}>Homepage credits</Link>
      </nav>
      {credits ? <AdminCreditLogos initialLogos={await getCreditLogos()} /> : <AdminWorkBank />}
    </div>
  );
}
