/**
 * Client chat and work-bank uploads. Prefer the shared project store.
 * Local setups often only have the Scoop store token, which is still a
 * read-write Blob credential and can accept client-portal files.
 */
export function clientBlobToken(): string | undefined {
  const token =
    process.env.BLOB_READ_WRITE_TOKEN?.trim() || process.env.SCOOP_READ_WRITE_TOKEN?.trim();
  return token || undefined;
}
