/**
 * One-time import of Drive filing settings from clients.csv into the portal's client records.
 *
 *   npx tsx scripts/import-drive-registry.ts                  # dry run (default), reads ./clients.csv
 *   npx tsx scripts/import-drive-registry.ts --apply          # writes to KV
 *   npx tsx scripts/import-drive-registry.ts other.csv --apply
 *
 * Make clients.csv by running scripts/drive-smoke-test.ts, then editing clients.draft.csv
 * so the slug column matches portal slugs. Rows with a blank tier are skipped.
 */
import { config } from 'dotenv';
import { readFile } from 'fs/promises';
import { resolve } from 'path';

config({ path: resolve(process.cwd(), '.env.local') });

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const CSV_PATH = args.find((arg) => !arg.startsWith('--')) ?? 'clients.csv';

const folderLink = (id: string | undefined) => (id ? `https://drive.google.com/drive/folders/${id}` : undefined);

async function main() {
  const { recordsFromCsv } = await import('../lib/drive/registry');
  const { checkDriveFiling, DriveFilingError, getClientRecordForAdmin, updateClientDriveFiling } = await import(
    '../lib/client-registry'
  );

  const records = recordsFromCsv(await readFile(CSV_PATH, 'utf8'));
  console.log(`${APPLY ? 'APPLYING' : 'DRY RUN (pass --apply to write)'}: ${records.length} tiered rows in ${CSV_PATH}\n`);

  const matched: string[] = [];
  const unmatched: string[] = [];
  const invalid: string[] = [];

  for (const row of records) {
    const client = await getClientRecordForAdmin(row.slug);
    if (!client) {
      unmatched.push(`${row.slug} (${row.displayName})`);
      continue;
    }

    const settings = {
      driveTier: row.tier,
      driveLink: folderLink(row.driveId),
      ...(row.tier === 'small'
        ? {
            designFilesLink: folderLink(row.designFilesFolderId),
            clientAssetsLink: folderLink(row.clientAssetsFolderId),
          }
        : {
            assetLibraryLink: folderLink(row.assetLibraryFolderId),
            projectsActiveLink: folderLink(row.projectsActiveFolderId),
          }),
    };

    try {
      checkDriveFiling(row.slug, settings);
      if (APPLY) await updateClientDriveFiling(row.slug, settings);
      const previous = client.driveFiling?.driveTier;
      matched.push(`${row.slug}: ${row.tier}${previous ? ` (was ${previous})` : ''}${client.active ? '' : ' [deactivated client]'}`);
    } catch (error) {
      const reason = error instanceof DriveFilingError ? error.problems.join('; ') : String(error);
      invalid.push(`${row.slug}: ${reason}`);
    }
  }

  const print = (title: string, lines: string[]) => {
    console.log(`${title}: ${lines.length}`);
    for (const line of lines) console.log(`  ${line}`);
    console.log('');
  };
  print(APPLY ? 'Updated' : 'Would update', matched);
  print('No portal client with that slug', unmatched);
  print('Invalid rows (not written)', invalid);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
