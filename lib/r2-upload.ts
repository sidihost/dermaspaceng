import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

/** Shared by chat, blog media and support attachments on Workers or Node. */
export async function uploadToR2(key: string, file: File): Promise<string> {
  const env = process.env
  for (const name of [
    'CLOUDFLARE_R2_ACCOUNT_ID', 'CLOUDFLARE_R2_ACCESS_KEY_ID',
    'CLOUDFLARE_R2_SECRET_ACCESS_KEY', 'CLOUDFLARE_R2_BUCKET_NAME',
    'CLOUDFLARE_R2_PUBLIC_URL',
  ]) {
    if (!env[name]?.trim()) throw new Error(`${name} must be configured for R2 uploads`)
  }
  // Resolve credentials at request time, not during the Next build.
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${env.CLOUDFLARE_R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.CLOUDFLARE_R2_ACCESS_KEY_ID!,
      secretAccessKey: env.CLOUDFLARE_R2_SECRET_ACCESS_KEY!,
    },
  })
  try {
    await client.send(new PutObjectCommand({
      Bucket: env.CLOUDFLARE_R2_BUCKET_NAME!,
      Key: key,
      Body: Buffer.from(await file.arrayBuffer()),
      ContentType: file.type,
      CacheControl: 'public, max-age=31536000, immutable',
    }))
  } finally {
    client.destroy()
  }
  // The authenticated S3 endpoint is NOT a public download URL.
  return `${env.CLOUDFLARE_R2_PUBLIC_URL!.replace(/\/+$/, '')}/${key}`
}
