import { redirect } from 'next/navigation';

// Preserve old bookmarks while managing credits inside the Work Bank.
export default function AdminCreditsPage() {
  redirect('/admin/work?tab=credits');
}
