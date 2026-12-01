// Thin wrapper over the Drive API: every call goes through a concurrency limiter
// and retries on rate limits, so building a 200-folder tree doesn't trip Google's quotas.

import { google, type drive_v3 } from "googleapis";
import { Readable } from "node:stream";

export const FOLDER_MIME = "application/vnd.google-apps.folder";

export interface DriveItem {
  id: string;
  name: string;
  url?: string;
  appProperties?: Record<string, string>;
}

/** Everything the folder bot needs from Drive. Swappable with an in-memory fake for tests. */
export interface DriveOps {
  listSharedDrives(): Promise<DriveItem[]>;
  listFolders(parentId: string): Promise<DriveItem[]>;
  findChild(parentId: string, name: string, kind: "folder" | "file"): Promise<DriveItem | null>;
  findByAppProperty(driveId: string, key: string, value: string): Promise<DriveItem | null>;
  createFolder(parentId: string, name: string, appProperties?: Record<string, string>): Promise<DriveItem>;
  createFile(parentId: string, name: string, mimeType: string, body: string | Buffer): Promise<DriveItem>;
  setAppProperties(fileId: string, appProperties: Record<string, string>): Promise<void>;
}

// ── helpers ────────────────────────────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Limits how many Drive calls run at once. */
export function createLimiter(max: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  return async function run<T>(fn: () => Promise<T>): Promise<T> {
    if (active < max) active++;
    else await new Promise<void>((resolve) => queue.push(resolve));
    try {
      return await fn();
    } finally {
      const next = queue.shift();
      if (next) next(); // hand the slot straight to the next waiter
      else active--;
    }
  };
}

function isRetryable(err: unknown): boolean {
  const e = err as {
    code?: number | string;
    status?: number;
    response?: { status?: number; data?: { error?: { errors?: Array<{ reason?: string }> } } };
    errors?: Array<{ reason?: string }>;
  };
  const status = typeof e?.code === "number" ? e.code : (e?.response?.status ?? e?.status);
  const reason = e?.errors?.[0]?.reason ?? e?.response?.data?.error?.errors?.[0]?.reason ?? "";
  if (typeof e?.code === "string" && /ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND/.test(e.code)) return true;
  if (status === 429) return true;
  if (typeof status === "number" && status >= 500) return true;
  return status === 403 && /rateLimitExceeded|userRateLimitExceeded/.test(reason);
}

export async function withRetry<T>(fn: () => Promise<T>, attempts = 6): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (!isRetryable(err) || i >= attempts - 1) throw err;
      await sleep(Math.min(16_000, 500 * 2 ** i) + Math.random() * 250);
    }
  }
}

/** Escapes a value for use inside a Drive query string literal. */
export const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`;

// ── Google implementation ──────────────────────────────────

/**
 * Auth via service account + domain-wide delegation, acting as GOOGLE_IMPERSONATE_USER.
 * Env: GOOGLE_SA_KEY_B64 (base64 of the JSON key), GOOGLE_IMPERSONATE_USER.
 */
function driveAuthFromEnv(env: NodeJS.ProcessEnv = process.env) {
  const b64 = env.GOOGLE_SA_KEY_B64;
  const subject = env.GOOGLE_IMPERSONATE_USER;
  if (!b64 || !subject) {
    throw new Error("Missing GOOGLE_SA_KEY_B64 or GOOGLE_IMPERSONATE_USER environment variable");
  }
  const key = JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as {
    client_email: string;
    private_key: string;
  };
  return new google.auth.JWT({
    email: key.client_email,
    key: key.private_key,
    scopes: ["https://www.googleapis.com/auth/drive"],
    subject,
  });
}

export function driveFromEnv(env: NodeJS.ProcessEnv = process.env): drive_v3.Drive {
  return google.drive({ version: "v3", auth: driveAuthFromEnv(env) });
}

/** Access token for a browser upload that lands directly in Drive. */
export async function driveAccessToken(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const token = await driveAuthFromEnv(env).getAccessToken();
  if (!token.token) {
    throw new Error("Missing GOOGLE_SA_KEY_B64 or GOOGLE_IMPERSONATE_USER environment variable");
  }
  return token.token;
}

export class GoogleDriveOps implements DriveOps {
  private run: ReturnType<typeof createLimiter>;

  constructor(
    private drive: drive_v3.Drive = driveFromEnv(),
    concurrency = 4,
  ) {
    this.run = createLimiter(concurrency);
  }

  private call<T>(fn: () => Promise<T>): Promise<T> {
    return this.run(() => withRetry(fn));
  }

  private static toItem(f: drive_v3.Schema$File | drive_v3.Schema$Drive): DriveItem {
    const file = f as drive_v3.Schema$File;
    return {
      id: f.id!,
      name: f.name!,
      url: file.webViewLink ?? (file.mimeType === FOLDER_MIME ? folderUrl(f.id!) : undefined),
      appProperties: (file.appProperties as Record<string, string> | undefined) ?? undefined,
    };
  }

  async listSharedDrives(): Promise<DriveItem[]> {
    const out: DriveItem[] = [];
    let pageToken: string | undefined;
    do {
      const res = await this.call(() => this.drive.drives.list({ pageSize: 100, pageToken }));
      out.push(...(res.data.drives ?? []).map(GoogleDriveOps.toItem));
      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken);
    return out;
  }

  async listFolders(parentId: string): Promise<DriveItem[]> {
    const out: DriveItem[] = [];
    let pageToken: string | undefined;
    do {
      const res = await this.call(() =>
        this.drive.files.list({
          q: `'${q(parentId)}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
          fields: "nextPageToken, files(id, name, mimeType, webViewLink, appProperties)",
          pageSize: 1000,
          pageToken,
          supportsAllDrives: true,
          includeItemsFromAllDrives: true,
        }),
      );
      out.push(...(res.data.files ?? []).map(GoogleDriveOps.toItem));
      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken);
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  async findChild(parentId: string, name: string, kind: "folder" | "file"): Promise<DriveItem | null> {
    const mime = kind === "folder" ? `mimeType = '${FOLDER_MIME}'` : `mimeType != '${FOLDER_MIME}'`;
    const res = await this.call(() =>
      this.drive.files.list({
        q: `'${q(parentId)}' in parents and name = '${q(name)}' and ${mime} and trashed = false`,
        fields: "files(id, name, mimeType, webViewLink, appProperties)",
        pageSize: 1,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      }),
    );
    const f = res.data.files?.[0];
    return f ? GoogleDriveOps.toItem(f) : null;
  }

  async findByAppProperty(driveId: string, key: string, value: string): Promise<DriveItem | null> {
    const res = await this.call(() =>
      this.drive.files.list({
        q: `appProperties has { key='${q(key)}' and value='${q(value)}' } and trashed = false`,
        fields: "files(id, name, mimeType, webViewLink, appProperties)",
        pageSize: 1,
        corpora: "drive",
        driveId,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      }),
    );
    const f = res.data.files?.[0];
    return f ? GoogleDriveOps.toItem(f) : null;
  }

  async createFolder(parentId: string, name: string, appProperties?: Record<string, string>) {
    const res = await this.call(() =>
      this.drive.files.create({
        requestBody: { name, mimeType: FOLDER_MIME, parents: [parentId], appProperties },
        fields: "id, name, mimeType, webViewLink, appProperties",
        supportsAllDrives: true,
      }),
    );
    return GoogleDriveOps.toItem(res.data);
  }

  async createFile(parentId: string, name: string, mimeType: string, body: string | Buffer) {
    const buf = typeof body === "string" ? Buffer.from(body, "utf8") : body;
    const res = await this.call(() =>
      this.drive.files.create({
        requestBody: { name, parents: [parentId] },
        // a fresh stream per attempt, so retries don't send an already-consumed body
        media: { mimeType, body: Readable.from(buf) },
        fields: "id, name, mimeType, webViewLink",
        supportsAllDrives: true,
      }),
    );
    return GoogleDriveOps.toItem(res.data);
  }

  async setAppProperties(fileId: string, appProperties: Record<string, string>) {
    await this.call(() =>
      this.drive.files.update({ fileId, requestBody: { appProperties }, supportsAllDrives: true }),
    );
  }
}
