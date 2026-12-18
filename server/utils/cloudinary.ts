import crypto from 'node:crypto';

interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  const url = process.env.CLOUDINARY_URL?.trim();
  if (url) {
    const match = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(url);
    if (match) {
      return { apiKey: match[1], apiSecret: match[2], cloudName: match[3] };
    }
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }
  return null;
}

export async function uploadToCloudinary(params: {
  buffer: Buffer;
  mimetype: string;
  filename: string;
  folder: string;
}): Promise<string | null> {
  const cfg = getCloudinaryConfig();
  if (!cfg) return null;

  const timestamp = Math.floor(Date.now() / 1000);
  const signString = `folder=${params.folder}&timestamp=${timestamp}${cfg.apiSecret}`;
  const signature = crypto.createHash('sha1').update(signString).digest('hex');

  const isAudioOrVideo = params.mimetype.startsWith('audio/') || params.mimetype.startsWith('video/');
  const resourceType = isAudioOrVideo ? 'video' : 'image';

  const form = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimetype });
  form.append('file', blob, params.filename);
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', params.folder);
  form.append('signature', signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/${resourceType}/upload`, {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Cloudinary upload failed (${res.status}): ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as { secure_url?: string };
  if (!data.secure_url) {
    throw new Error('Cloudinary did not return a secure_url');
  }
  return data.secure_url;
}
