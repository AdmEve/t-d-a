import sharp from 'sharp';

export interface ProcessedPhotoBuffers {
  sharpBuffer: Buffer;
  blurredBuffer: Buffer;
  mimeType: 'image/webp';
}

/**
 * Generates two distinct WebP images from an uploaded photo:
 * 1) sharpBuffer: EXIF-stripped (removes GPS/camera metadata), crisp portrait WebP.
 * 2) blurredBuffer: irreversibly downsampled + heavy Gaussian-blurred portrait WebP
 *    so locked/privacy-blurred images can never be unblurred on the client.
 */
export async function processProfilePhoto(inputBuffer: Buffer): Promise<ProcessedPhotoBuffers> {
  // .rotate() honors EXIF orientation; omitting .withMetadata() strips all EXIF/GPS tags.
  const sharpBuffer = await sharp(inputBuffer)
    .rotate()
    .resize({ width: 900, height: 1200, fit: 'cover', position: 'attention' })
    .webp({ quality: 84 })
    .toBuffer();

  // Downsample -> heavy Gaussian blur -> upscale so pixel reconstruction is mathematically impossible.
  const blurredBuffer = await sharp(sharpBuffer)
    .resize({ width: 72, height: 96, fit: 'cover' })
    .blur(12)
    .resize({ width: 600, height: 800, fit: 'cover' })
    .webp({ quality: 72 })
    .toBuffer();

  return {
    sharpBuffer,
    blurredBuffer,
    mimeType: 'image/webp',
  };
}

/**
 * Generates an attractive portrait artwork PNG/Buffer via sharp SVG rendering
 * for realistic demo seeding and automated tests (zero broken external URLs).
 */
function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function renderSeedPortrait(params: {
  initials: string;
  accentFrom: string;
  accentTo: string;
  emoji: string;
  subtitle: string;
}): Promise<Buffer> {
  const safeInitials = escapeXml(params.initials);
  const safeSubtitle = escapeXml(params.subtitle);
  const svg = `
  <svg width="900" height="1200" viewBox="0 0 900 1200" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${params.accentFrom}" />
        <stop offset="55%" stop-color="#1E1730" />
        <stop offset="100%" stop-color="${params.accentTo}" />
      </linearGradient>
      <radialGradient id="glow1" cx="25%" cy="22%" r="48%">
        <stop offset="0%" stop-color="rgba(255,255,255,0.28)" />
        <stop offset="100%" stop-color="rgba(255,255,255,0)" />
      </radialGradient>
      <radialGradient id="glow2" cx="80%" cy="72%" r="45%">
        <stop offset="0%" stop-color="rgba(245,196,81,0.22)" />
        <stop offset="100%" stop-color="rgba(245,196,81,0)" />
      </radialGradient>
    </defs>
    <rect width="900" height="1200" fill="url(#bg)" />
    <rect width="900" height="1200" fill="url(#glow1)" />
    <rect width="900" height="1200" fill="url(#glow2)" />
    <circle cx="450" cy="435" r="185" fill="rgba(255,255,255,0.11)" stroke="rgba(255,255,255,0.26)" stroke-width="3" />
    <circle cx="450" cy="400" r="78" fill="rgba(255,255,255,0.22)" />
    <path d="M315 585 C330 495 570 495 585 585" fill="rgba(255,255,255,0.19)" />
    <text x="450" y="425" font-size="78" font-family="sans-serif" font-weight="700" fill="#FFFFFF" text-anchor="middle">${safeInitials}</text>
    <rect x="255" y="690" width="390" height="64" rx="32" fill="rgba(13,11,20,0.45)" stroke="rgba(255,255,255,0.18)" />
    <text x="450" y="732" font-size="28" font-family="sans-serif" fill="#F8F5FF" text-anchor="middle">${safeSubtitle}</text>
  </svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}
