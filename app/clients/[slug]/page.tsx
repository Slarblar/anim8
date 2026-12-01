import { resolveClientPortal } from '@/lib/client-portal-access';
import { ClientPortal } from '@/components/clients/ClientPortal';
import { getClientPortalTasks } from '@/lib/asana';
import { requireAdminSession } from '@/lib/auth-guards';
import { getBriefFolders } from '@/lib/client-drive-folders';
import { portalTasksForViewer } from '@/lib/client-final-links';
import { clientUploadTarget } from '@/lib/client-upload-target';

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
  const shareFinalLinks = client.shareFinalLinks === true;
  const uploadTarget = clientUploadTarget(client);
  const admin = await requireAdminSession();

  try {
    const tasks = await getClientPortalTasks(
      client.filters,
      client.intakeProjectGid,
      { engagement: client.engagement, names: [client.displayName, client.slug] }
    );
    const visible = portalTasksForViewer(tasks, {
      shareFinalLinks,
      studio: Boolean(admin),
    });
    pendingProjects = visible.pending;
    approvedProjects = visible.approved;
    activeProjects = visible.active;
    pastProjects = visible.past;
  } catch (err) {
    console.error('Failed to load client tasks', err);
    tasksError =
      'We could not load your projects right now. You can still submit a new request below.';
  }

  // Internal Drive links and folder generation: studio admins previewing the portal.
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
      uploadTarget={uploadTarget ? { openUrl: uploadTarget.openUrl, sharedDrive: uploadTarget.sharedDrive } : null}
      frameReviewLinks={client.frameReviewLinks}
      shareFinalLinks={shareFinalLinks}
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
