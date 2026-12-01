import { expect, it } from 'vitest';
import { clientUploadTarget } from './client-upload-target';

const JASON_DRIVE = '0AB-EM8BNnHFUUk9PVA';

it('sends retainer uploads to the client shared drive', () => {
  const target = clientUploadTarget({
    driveFolderUrl: 'https://drive.google.com/drive/folders/1PublicFolder00',
    driveFiling: { driveTier: 'retainer', driveLink: JASON_DRIVE },
  });
  expect(target).toEqual({
    parentId: JASON_DRIVE,
    openUrl: `https://drive.google.com/drive/folders/${JASON_DRIVE}`,
    sharedDrive: true,
  });
});

it('uses the public folder when there is no shared drive', () => {
  expect(
    clientUploadTarget({
      driveFolderUrl: 'https://drive.google.com/drive/folders/1PublicFolder00',
      driveFiling: { driveTier: 'small', driveLink: '0ADesignDrive00', designFilesLink: '1d', clientAssetsLink: '1c' },
    })
  ).toMatchObject({ parentId: '1PublicFolder00', sharedDrive: false });
  expect(clientUploadTarget({})).toBeNull();
});
