import { resolveClientPortal } from '@/lib/client-portal-access';
import { ClientPortal } from '@/components/clients/ClientPortal';
import { getClientPortalTasks } from '@/lib/asana';
import { requireAdminSession } from '@/lib/auth-guards';
import { getBriefFolders } from '@/lib/client-drive-folders';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: { slug: string };
  searchParams: { submitted?: string; name?: string };
};

export default async function ClientPortalPage({ params, searchParams }: PageProps) {
  const client = await resolveClientPortal(params.slug);

  let pendingProjects: Awaited<ReturnType<typeof getClientPortalTasks>>['pending'] = [];
  let approvedProjects: Awaited<ReturnType<typeof getClientPortalTasks>>['approved'] = [];
  let activeProjects: Awaited<ReturnType<typeof getClientPortalTasks>>['active'] = [];
  let pastProjects: Awaited<ReturnType<typeof getClientPortalTasks>>['past'] = [];
  let tasksError: string | null = null;

  try {
    const tasks = await getClientPortalTasks(
      client.filters,
      client.intakeProjectGid,
      { engagement: client.engagement, names: [client.displayName, client.slug] }
    );
    pendingProjects = tasks.pending;
    approvedProjects = tasks.approved;
    activeProjects = tasks.active;
    pastProjects = tasks.past;
  } catch (err) {
    console.error('Failed to load client tasks', err);
    tasksError =
      'We could not load your projects right now. You can still submit a new request below.';
  }

  // Internal Drive links and folder generation: studio admins previewing the portal.
  const admin = await requireAdminSession();
  let studioDriveFolders: Record<string, string> | undefined;
  if (admin) {
    const gids = [...pendingProjects, ...approvedProjects, ...activeProjects, ...pastProjects].map((t) => t.gid);
    studioDriveFolders = await getBriefFolders(gids).catch((err) => {
      console.error('Failed to load brief Drive folders', err);
      return undefined;
    });
  }

  return (
    <ClientPortal
      slug={client.slug}
      displayName={client.displayName}
      driveFolderUrl={client.driveFolderUrl}
      frameReviewLinks={client.frameReviewLinks}
      studioDriveFolders={studioDriveFolders}
      canGenerateFolders={Boolean(admin)}
      pendingProjects={pendingProjects}
      approvedProjects={approvedProjects}
      activeProjects={activeProjects}
      pastProjects={pastProjects}
      tasksError={tasksError}
      showSubmittedSuccess={searchParams.submitted === '1'}
      submittedName={typeof searchParams.name === 'string' ? searchParams.name : ''}
    />
  );
}
