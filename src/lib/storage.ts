import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSupabaseAdmin } from "@/lib/db";
import { stripEnvComment } from "@/lib/utils";

export const SUPABASE_STORAGE_BUCKET = "re-launch-assets";

export interface UploadResult {
  provider: "supabase" | "r2";
  storagePath: string;
  publicUrl: string;
}

function getStorageProvider(): "supabase" | "r2" {
  const raw = stripEnvComment(process.env.STORAGE_PROVIDER).toLowerCase();
  const hasR2Creds =
    Boolean(stripEnvComment(process.env.R2_ACCOUNT_ID)) &&
    Boolean(stripEnvComment(process.env.R2_ACCESS_KEY_ID)) &&
    Boolean(stripEnvComment(process.env.R2_SECRET_ACCESS_KEY)) &&
    Boolean(stripEnvComment(process.env.R2_BUCKET_NAME)) &&
    Boolean(stripEnvComment(process.env.R2_PUBLIC_URL));

  if (raw === "r2" && hasR2Creds) return "r2";
  return "supabase";
}

function sanitizeFileName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "file";
}

export async function uploadAssetBuffer(input: {
  pathPrefix: string;
  fileName: string;
  buffer: Buffer;
  contentType: string;
}): Promise<UploadResult> {
  const provider = getStorageProvider();
  const cleanName = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${sanitizeFileName(input.fileName)}`;
  const storagePath = `${input.pathPrefix.replace(/^\/+|\/+$/g, "")}/${cleanName}`;

  if (provider === "r2") {
    const accountId = stripEnvComment(process.env.R2_ACCOUNT_ID);
    const accessKeyId = stripEnvComment(process.env.R2_ACCESS_KEY_ID);
    const secretAccessKey = stripEnvComment(process.env.R2_SECRET_ACCESS_KEY);
    const bucket = stripEnvComment(process.env.R2_BUCKET_NAME);
    const publicBase = stripEnvComment(process.env.R2_PUBLIC_URL).replace(/\/+$/, "");

    const client = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storagePath,
        Body: input.buffer,
        ContentType: input.contentType,
      })
    );

    return {
      provider: "r2",
      storagePath,
      publicUrl: `${publicBase}/${storagePath}`,
    };
  }

  const sb = getSupabaseAdmin();
  const { error } = await sb.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, input.buffer, {
      contentType: input.contentType,
      upsert: true,
    });

  if (error) {
    throw new Error(`Supabase Storage upload failed (${storagePath}): ${error.message}`);
  }

  const { data } = sb.storage.from(SUPABASE_STORAGE_BUCKET).getPublicUrl(storagePath);
  return {
    provider: "supabase",
    storagePath,
    publicUrl: data.publicUrl,
  };
}

export async function deleteAssetObject(storagePath: string): Promise<void> {
  if (!storagePath) return;
  const provider = getStorageProvider();
  if (provider === "supabase") {
    const sb = getSupabaseAdmin();
    await sb.storage.from(SUPABASE_STORAGE_BUCKET).remove([storagePath]);
  }
}
