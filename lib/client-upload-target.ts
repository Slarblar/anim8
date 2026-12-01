import type { ClientRecord } from './client-registry';
import { parseDriveFolderId } from './drive/registry';

export type ClientUploadTarget = {
  parentId: string;
  openUrl: string;
  /** True when files land in the client's own shared drive, not a public folder. */
  sharedDrive: boolean;
};

/**
 * Portal uploads prefer the retainer shared drive. A public folder is the fallback
 * for clients who don't have their own drive.
 */
export function clientUploadTarget(
  client: Pick<ClientRecord, 'driveFolderUrl' | 'driveFiling'>
): ClientUploadTarget | null {
  if (client.driveFiling?.driveTier === 'retainer') {
    const driveId = parseDriveFolderId(client.driveFiling.driveLink);
    if (driveId) {
      return {
        parentId: driveId,
        openUrl: `https://drive.google.com/drive/folders/${driveId}`,
        sharedDrive: true,
      };
    }
  }

  const folderId = parseDriveFolderId(client.driveFolderUrl);
  if (!folderId) return null;
  return {
    parentId: folderId,
    openUrl: client.driveFolderUrl ?? `https://drive.google.com/drive/folders/${folderId}`,
    sharedDrive: false,
  };
}
