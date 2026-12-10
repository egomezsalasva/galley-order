/**
 * Smoke-test Google Drive invoice credentials.
 * Usage: pnpm drive:test
 *
 * Prefers GOOGLE_DRIVE_CREDENTIALS_FILE (path to the downloaded JSON key).
 * Falls back to GOOGLE_DRIVE_CLIENT_EMAIL + GOOGLE_DRIVE_PRIVATE_KEY.
 */
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { google } from "googleapis";

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
}

function normalizePrivateKey(raw) {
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
      "private_key does not look like a PEM key (missing BEGIN).\n" +
        "Easiest fix: set GOOGLE_DRIVE_CREDENTIALS_FILE=/absolute/path/to/your-key.json",
    );
  }
  return key;
}

function loadCredentials() {
  const credentialsFile =
    process.env.GOOGLE_DRIVE_CREDENTIALS_FILE?.trim() ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

  if (credentialsFile) {
    console.log(`Loading credentials file: ${credentialsFile}`);
    const json = JSON.parse(readFileSync(credentialsFile, "utf8"));
    if (!json.client_email || !json.private_key) {
      throw new Error("Credentials JSON missing client_email/private_key");
    }
    return {
      client_email: json.client_email,
      private_key: normalizePrivateKey(json.private_key),
    };
  }

  const email = requireEnv("GOOGLE_DRIVE_CLIENT_EMAIL");
  const keyRaw = requireEnv("GOOGLE_DRIVE_PRIVATE_KEY");
  console.log("Using GOOGLE_DRIVE_CLIENT_EMAIL + GOOGLE_DRIVE_PRIVATE_KEY");
  console.log(
    `  private_key preview: len=${keyRaw.length}, hasBEGIN=${keyRaw.includes("BEGIN")}, starts=${JSON.stringify(keyRaw.slice(0, 24))}`,
  );
  return {
    client_email: email,
    private_key: normalizePrivateKey(keyRaw),
  };
}

const folderId = requireEnv("GOOGLE_DRIVE_FOLDER_ID");
const credentials = loadCredentials();

console.log(`  email: ${credentials.client_email}`);
console.log(`  folder: ${folderId}`);

const auth = new google.auth.GoogleAuth({
  credentials,
  scopes: ["https://www.googleapis.com/auth/drive"],
});
const drive = google.drive({ version: "v3", auth });

console.log("Checking root folder…");
const root = await drive.files.get({
  fileId: folderId,
  fields: "id, name, mimeType",
  supportsAllDrives: true,
});
console.log(`Root OK: ${root.data.name} (${root.data.id})`);

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const fileName = `galley-drive-test-${stamp}.pdf`;

const pdfBytes = Buffer.from(
  `%PDF-1.1
1 0 obj<<>>endobj
2 0 obj<< /Length 44 >>stream
BT /F1 12 Tf 100 700 Td (Galley Drive test) Tj ET
endstream
endobj
3 0 obj<< /Type /Page /Parent 4 0 R /Contents 2 0 R >>endobj
4 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj
5 0 obj<< /Type /Catalog /Pages 4 0 R >>endobj
xref
0 6
trailer<< /Root 5 0 R /Size 6 >>
startxref
0
%%EOF
`,
);

console.log(`Uploading ${fileName}…`);
const created = await drive.files.create({
  requestBody: {
    name: fileName,
    parents: [folderId],
  },
  media: {
    mimeType: "application/pdf",
    body: Readable.from(pdfBytes),
  },
  fields: "id, name, webViewLink",
  supportsAllDrives: true,
});

console.log("Upload OK:");
console.log(`  id:   ${created.data.id}`);
console.log(`  name: ${created.data.name}`);
console.log(`  link: ${created.data.webViewLink ?? "(none)"}`);

console.log("Cleaning up test file…");
try {
  await drive.files.update({
    fileId: created.data.id,
    requestBody: { trashed: true },
    supportsAllDrives: true,
  });
  console.log("Trashed test file.");
} catch (error) {
  console.warn(
    "Cleanup skipped (upload still succeeded):",
    error instanceof Error ? error.message : error,
  );
}
console.log("Drive credentials work.");
