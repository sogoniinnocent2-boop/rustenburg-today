/**
 * Optional S3-compatible offsite upload (AWS S3 / Cloudflare R2 / MinIO).
 * Credentials stay in env — never logged. Used after a successful directory offsite copy.
 *
 * BACKUP_S3_ENDPOINT   e.g. https://<account>.r2.cloudflarestorage.com  (omit for AWS)
 * BACKUP_S3_REGION     e.g. auto | us-east-1
 * BACKUP_S3_BUCKET
 * BACKUP_S3_ACCESS_KEY
 * BACKUP_S3_SECRET_KEY
 * BACKUP_S3_PREFIX     optional key prefix, default rustenburg-backups/
 */
import { createHash, createHmac } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type S3BackupConfig = {
  endpoint: string | null;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  prefix: string;
};

export function readS3BackupConfig(): S3BackupConfig | null {
  const bucket = process.env.BACKUP_S3_BUCKET?.trim();
  const accessKey = process.env.BACKUP_S3_ACCESS_KEY?.trim();
  const secretKey = process.env.BACKUP_S3_SECRET_KEY?.trim();
  if (!bucket || !accessKey || !secretKey) return null;
  return {
    endpoint: process.env.BACKUP_S3_ENDPOINT?.trim() || null,
    region: process.env.BACKUP_S3_REGION?.trim() || "auto",
    bucket,
    accessKey,
    secretKey,
    prefix: (process.env.BACKUP_S3_PREFIX?.trim() || "rustenburg-backups/").replace(/^\/+/, ""),
  };
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function amzDate(now = new Date()): { amz: string; day: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amz: iso, day: iso.slice(0, 8) };
}

export async function putObjectS3(config: S3BackupConfig, key: string, body: Buffer, contentType: string): Promise<string> {
  const { amz, day } = amzDate();
  const host = config.endpoint
    ? new URL(config.endpoint).host
    : `${config.bucket}.s3.${config.region === "auto" ? "us-east-1" : config.region}.amazonaws.com`;
  const canonicalUri = config.endpoint ? `/${config.bucket}/${key}` : `/${key}`;
  const url = config.endpoint
    ? `${config.endpoint.replace(/\/$/, "")}/${config.bucket}/${key}`
    : `https://${host}/${key}`;

  const payloadHash = sha256Hex(body);
  const canonicalHeaders =
    `content-type:${contentType}\n` + `host:${host}\n` + `x-amz-content-sha256:${payloadHash}\n` + `x-amz-date:${amz}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = ["PUT", canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const region = config.region === "auto" ? "auto" : config.region;
  const credentialScope = `${day}/${region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amz, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const dateKey = hmac(`AWS4${config.secretKey}`, day);
  const regionKey = hmac(dateKey, region);
  const serviceKey = hmac(regionKey, "s3");
  const signingKey = hmac(serviceKey, "aws4_request");
  const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");
  const authorization =
    `AWS4-HMAC-SHA256 Credential=${config.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: authorization,
      "Content-Type": contentType,
      "Content-Length": String(body.length),
      Host: host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amz,
    },
    body: new Uint8Array(body),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`S3 PUT failed (${response.status}): ${text.slice(0, 200)}`);
  }
  return url.split("?")[0];
}

/** Upload DB + uploads tree + manifest. Returns object URIs (no secrets). */
export async function uploadBackupArtifactsToS3(localDb: string, localUploads: string, localManifest: string): Promise<{
  dbUri: string;
  manifestUri: string;
  uploadFiles: number;
}> {
  const config = readS3BackupConfig();
  if (!config) throw new Error("BACKUP_S3_* credentials are not fully configured");
  const base = path.basename(localDb, ".db");
  const dbUri = await putObjectS3(config, `${config.prefix}${base}.db`, fs.readFileSync(localDb), "application/octet-stream");
  const manifestUri = await putObjectS3(
    config,
    `${config.prefix}${base}-manifest.json`,
    fs.readFileSync(localManifest),
    "application/json",
  );
  let uploadFiles = 0;
  if (fs.existsSync(localUploads)) {
    const queue: Array<{ full: string; rel: string }> = [];
    const collect = (dir: string, prefix: string) => {
      for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        const rel = path.join(prefix, name).replaceAll("\\", "/");
        if (fs.statSync(full).isDirectory()) collect(full, rel);
        else queue.push({ full, rel });
      }
    };
    collect(localUploads, "");
    for (const item of queue) {
      await putObjectS3(
        config,
        `${config.prefix}${base}-uploads/${item.rel}`,
        fs.readFileSync(item.full),
        "application/octet-stream",
      );
      uploadFiles += 1;
    }
  }
  return { dbUri, manifestUri, uploadFiles };
}
