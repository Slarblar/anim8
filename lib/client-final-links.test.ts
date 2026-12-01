import { expect, it } from 'vitest';
import { clientFinalLinkUrl, portalTasksForViewer } from './client-final-links';

const tasks = {
  pending: [{ gid: '1', finalLink: 'https://drive.google.com/drive/folders/abc' }],
  approved: [{ gid: '2', finalLink: 'javascript:alert(1)' }],
  active: [{ gid: '3', finalLink: null }],
  past: [{ gid: '4', finalLink: '  https://f.io/cut  ' }],
};

it('keeps only https final links', () => {
  expect(clientFinalLinkUrl(' https://drive.google.com/drive/folders/abc ')).toBe(
    'https://drive.google.com/drive/folders/abc'
  );
  expect(clientFinalLinkUrl('http://drive.google.com/x')).toBeNull();
  expect(clientFinalLinkUrl('not a url')).toBeNull();
  expect(clientFinalLinkUrl(null)).toBeNull();
});

it('shares sanitized final links and hides them from everyone else', () => {
  const shared = portalTasksForViewer(tasks, { shareFinalLinks: true, studio: false });
  expect(shared.pending[0]?.finalLink).toBe('https://drive.google.com/drive/folders/abc');
  expect(shared.approved[0]?.finalLink).toBeNull();
  expect(shared.past[0]?.finalLink).toBe('https://f.io/cut');

  const hidden = portalTasksForViewer(tasks, { shareFinalLinks: false, studio: false });
  expect(hidden.pending[0]?.finalLink).toBeNull();
  expect(hidden.past[0]?.finalLink).toBeNull();

  const studio = portalTasksForViewer(tasks, { shareFinalLinks: false, studio: true });
  expect(studio).toBe(tasks);
});
