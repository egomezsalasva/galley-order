import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { google, type drive_v3 } from "googleapis";

type ServiceAccountCreds = {
  client_email: string;
  private_key: string;
};

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
}

export function normalizePrivateKey(raw: string): string {
  let key = raw.trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1);
  }
  while (key.includes("\\n")) {
    key = key.replace(/\\n/g, "\n");
  }
  key = key.replace(/\r\n/g, "\n").trim();
  if (!key.includes("BEGIN")) {
    throw new Error(
      "GOOGLE_DRIVE_PRIVATE_KEY does not look like a PEM key (missing BEGIN).",
    );
  }
  return key;
}

function loadCredentials(): ServiceAccountCreds {
  const credentialsFile =
    process.env.GOOGLE_DRIVE_CREDENTIALS_FILE?.trim() ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

  if (credentialsFile) {
    const raw = readFileSync(credentialsFile, "utf8");
    const json = JSON.parse(raw) as {
      client_email?: string;
      private_key?: string;
    };
    if (!json.client_email || !json.private_key) {
      throw new Error(
        `Credentials file missing client_email/private_key: ${credentialsFile}`,
      );
    }
    return {
      client_email: json.client_email,
      private_key: normalizePrivateKey(json.private_key),
    };
  }

  return {
    client_email: requireEnv("GOOGLE_DRIVE_CLIENT_EMAIL"),
    private_key: normalizePrivateKey(requireEnv("GOOGLE_DRIVE_PRIVATE_KEY")),
  };
}

function getDriveClient(): drive_v3.Drive {
  const credentials = loadCredentials();
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/drive"],
  });
  return google.drive({ version: "v3", auth });
}

function rootFolderId(): string {
  return requireEnv("GOOGLE_DRIVE_FOLDER_ID");
}

async function findChildFolder(
  drive: drive_v3.Drive,
  parentId: string,
  name: string,
): Promise<string | null> {
  const escaped = name.replace(/'/g, "\\'");
  const res = await drive.files.list({
    q: `'${parentId}' in parents and name = '${escaped}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: "files(id, name)",
    pageSize: 1,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  return res.data.files?.[0]?.id ?? null;
}

async function ensureChildFolder(
  drive: drive_v3.Drive,
  parentId: string,
  name: string,
): Promise<string> {
  const existing = await findChildFolder(drive, parentId, name);
  if (existing) return existing;

  const created = await drive.files.create({
    requestBody: {
      name,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parentId],
    },
    fields: "id",
    supportsAllDrives: true,
  });
  const id = created.data.id;
  if (!id) throw new Error(`Failed to create Drive folder: ${name}`);
  return id;
}

/** Ensure nested folders under the configured root; returns the leaf folder id. */
export async function ensureDriveFolderPath(
  segments: string[],
): Promise<string> {
  const drive = getDriveClient();
  let parentId = rootFolderId();
  for (const segment of segments) {
    const clean = segment.trim();
    if (!clean) continue;
    parentId = await ensureChildFolder(drive, parentId, clean);
  }
  return parentId;
}

export async function uploadDrivePdf(input: {
  folderId: string;
  fileName: string;
  bytes: Buffer;
}): Promise<{ fileId: string; webViewLink: string | null }> {
  const drive = getDriveClient();
  const created = await drive.files.create({
    requestBody: {
      name: input.fileName,
      parents: [input.folderId],
    },
    media: {
      mimeType: "application/pdf",
      body: Readable.from(input.bytes),
    },
    fields: "id, webViewLink",
    supportsAllDrives: true,
  });
  const fileId = created.data.id;
  if (!fileId) throw new Error("Drive upload returned no file id");
  return {
    fileId,
    webViewLink: created.data.webViewLink ?? null,
  };
}

export async function downloadDriveFile(fileId: string): Promise<Buffer> {
  const drive = getDriveClient();
  const res = await drive.files.get(
    {
      fileId,
      alt: "media",
      supportsAllDrives: true,
    },
    { responseType: "arraybuffer" },
  );
  return Buffer.from(res.data as ArrayBuffer);
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const drive = getDriveClient();
  try {
    await drive.files.update({
      fileId,
      requestBody: { trashed: true },
      supportsAllDrives: true,
    });
  } catch (error) {
    const status = (error as { code?: number }).code;
    if (status === 404) return;
    // Fallback: hard delete when trash is not allowed.
    try {
      await drive.files.delete({
        fileId,
        supportsAllDrives: true,
      });
    } catch (deleteError) {
      const deleteStatus = (deleteError as { code?: number }).code;
      if (deleteStatus === 404) return;
      throw deleteError;
    }
  }
}

/** Lightweight connectivity check: list the root folder metadata. */
export async function pingDriveRoot(): Promise<{
  id: string;
  name: string | null;
}> {
  const drive = getDriveClient();
  const folderId = rootFolderId();
  const res = await drive.files.get({
    fileId: folderId,
    fields: "id, name, mimeType",
    supportsAllDrives: true,
  });
  if (!res.data.id) throw new Error("Drive root folder not found");
  return { id: res.data.id, name: res.data.name ?? null };
}
