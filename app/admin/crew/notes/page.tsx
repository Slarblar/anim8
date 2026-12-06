import { Suspense } from 'react';
import { AdminCrewNotes } from '@/components/admin/AdminCrewNotes';
import { adminBody } from '@/components/admin/admin-ui';

export default function CrewNotesPage() {
  return (
    <Suspense fallback={<p className={adminBody}>Loading crew notes…</p>}>
      <AdminCrewNotes />
    </Suspense>
  );
}
