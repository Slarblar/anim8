import { AdminCreditLogos } from '@/components/admin/AdminCreditLogos';
import { getCreditLogos } from '@/lib/credit-logos';

export const dynamic = 'force-dynamic';

export default async function AdminCreditsPage() {
  const logos = await getCreditLogos();
  return <AdminCreditLogos initialLogos={logos} />;
}
