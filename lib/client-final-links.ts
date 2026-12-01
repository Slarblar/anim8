/** Asana "Link Final" shown on a partner's project card. Only https links are safe to render. */
export function clientFinalLinkUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' || !url.hostname) return null;
    return url.toString();
  } catch {
    return null;
  }
}

type WithFinalLink = { finalLink: string | null };

function withVisibility<T extends WithFinalLink>(task: T, include: boolean): T {
  const finalLink = include ? clientFinalLinkUrl(task.finalLink) : null;
  return finalLink === task.finalLink ? task : { ...task, finalLink };
}

export type PortalTaskLists<T extends WithFinalLink> = {
  pending: T[];
  approved: T[];
  active: T[];
  past: T[];
};

/**
 * Partners see each project's Asana final link. Everyone else gets it stripped,
 * except a studio admin preview, which still needs the raw value to know whether
 * a folder has already been filed.
 */
export function portalTasksForViewer<T extends PortalTaskLists<WithFinalLink>>(
  tasks: T,
  options: { shareFinalLinks: boolean; studio: boolean }
): T {
  if (!options.shareFinalLinks && options.studio) return tasks;
  const include = options.shareFinalLinks;
  return {
    ...tasks,
    pending: tasks.pending.map((task) => withVisibility(task, include)),
    approved: tasks.approved.map((task) => withVisibility(task, include)),
    active: tasks.active.map((task) => withVisibility(task, include)),
    past: tasks.past.map((task) => withVisibility(task, include)),
  };
}
