import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { config } from '../config.js';
import { processProfilePhoto } from './image-processor.js';

export interface MediaStorage {
  saveProfilePhoto(inputBuffer: Buffer): Promise<{
    id: string;
    sharpKey: string;
    blurredKey: string;
  }>;
  saveRawMedia(folder: 'videos' | 'voices', ext: string, buffer: Buffer, contentType: string): Promise<string>;
  getPublicUrl(key: string): string;
  readLocalFile(key: string): Promise<Buffer | null>;
  mode: 's3' | 'local';
}

export function createMediaStorage(localDir = config.localMediaDir): MediaStorage {
  const useS3 = Boolean(config.s3.endpoint && config.s3.accessKey && config.s3.secretKey);

  if (useS3) {
    const client = new S3Client({
      region: config.s3.region,
      endpoint: config.s3.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.s3.accessKey,
        secretAccessKey: config.s3.secretKey,
      },
    });

    const putObject = async (key: string, body: Buffer, contentType: string) => {
      await client.send(
        new PutObjectCommand({
          Bucket: config.s3.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
    };

    const baseUrl = (config.s3.publicBaseUrl || `${config.s3.endpoint}/${config.s3.bucket}`).replace(/\/$/, '');

    return {
      mode: 's3',
      async saveProfilePhoto(inputBuffer: Buffer) {
        const id = randomUUID();
        const { sharpBuffer, blurredBuffer, mimeType } = await processProfilePhoto(inputBuffer);
        const sharpKey = `sharp/${id}.webp`;
        const blurredKey = `blurred/${id}.webp`;
        await Promise.all([
          putObject(sharpKey, sharpBuffer, mimeType),
          putObject(blurredKey, blurredBuffer, mimeType),
        ]);
        return { id, sharpKey, blurredKey };
      },
      async saveRawMedia(folder, ext, buffer, contentType) {
        const key = `${folder}/${randomUUID()}.${ext}`;
        await putObject(key, buffer, contentType);
        return key;
      },
      getPublicUrl(key: string) {
        return `${baseUrl}/${key}`;
      },
      async readLocalFile() {
        return null;
      },
    };
  }

  return {
    mode: 'local',
    async saveProfilePhoto(inputBuffer: Buffer) {
      const id = randomUUID();
      const { sharpBuffer, blurredBuffer } = await processProfilePhoto(inputBuffer);
      const sharpKey = `sharp/${id}.webp`;
      const blurredKey = `blurred/${id}.webp`;

      await fs.mkdir(path.join(localDir, 'sharp'), { recursive: true });
      await fs.mkdir(path.join(localDir, 'blurred'), { recursive: true });

      await Promise.all([
        fs.writeFile(path.join(localDir, sharpKey), sharpBuffer),
        fs.writeFile(path.join(localDir, blurredKey), blurredBuffer),
      ]);

      return { id, sharpKey, blurredKey };
    },
    async saveRawMedia(folder, ext, buffer) {
      const key = `${folder}/${randomUUID()}.${ext}`;
      await fs.mkdir(path.join(localDir, folder), { recursive: true });
      await fs.writeFile(path.join(localDir, key), buffer);
      return key;
    },
    getPublicUrl(key: string) {
      return `/media/${key}`;
    },
    async readLocalFile(key: string) {
      // Prevent path traversal strictly
      const safe = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, '');
      const fullPath = path.join(localDir, safe);
      if (!fullPath.startsWith(path.resolve(localDir))) return null;
      try {
        return await fs.readFile(fullPath);
      } catch {
        return null;
      }
    },
  };
}
