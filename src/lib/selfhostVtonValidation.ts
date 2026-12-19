export interface EngineUrlValidation {
  ok: boolean;
  normalized?: string;
  error?: string;
}

const METADATA_HOSTS = new Set([
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
]);

function isLoopbackHost(host: string): boolean {
  return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
}

function isLinkLocalOrMetadata(host: string): boolean {
  const lower = host.toLowerCase();
  if (METADATA_HOSTS.has(lower)) return true;
  if (/^169\.254\./.test(lower)) return true;
  if (/^0\./.test(lower)) return true;
  return false;
}

/**
 * Validates server-side VTON_SELFHOST_URL.
 * - Accepts https:// for remote/tunnel GPU hosts.
 * - Accepts http:// strictly for explicit loopback hosts (same-machine local engine).
 * - Rejects embedded credentials and cloud metadata / link-local addresses.
 */
export function validateSelfHostEngineUrl(rawUrl: string): EngineUrlValidation {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Self-hosted engine URL is not configured.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Self-hosted engine URL is invalid.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Engine URL must not contain embedded credentials.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || isLinkLocalOrMetadata(host)) {
    return { ok: false, error: 'Engine host is not permitted.' };
  }
  if (parsed.protocol === 'https:') {
    return { ok: true, normalized: parsed.toString().replace(/\/+$/, '') };
  }
  if (parsed.protocol === 'http:' && isLoopbackHost(host)) {
    return { ok: true, normalized: parsed.toString().replace(/\/+$/, '') };
  }
  return {
    ok: false,
    error: 'Remote self-hosted engine URLs must use HTTPS (HTTP is only allowed for localhost/127.0.0.1).',
  };
}

export function detectImageMimeFromMagicBytes(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateBase64ImageWithMagic(
  dataUrl: string,
  maxMb: number,
  allowedFormats: string[] = ['image/jpeg', 'image/png', 'image/webp']
): { ok: boolean; mime?: string; byteLength?: number; error?: string } {
  const trimmed = (dataUrl || '').trim();
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(trimmed);
  if (!match) {
    return { ok: false, error: 'Image must be a valid JPEG, PNG, or WebP upload.' };
  }
  const declaredMime = match[1];
  if (!allowedFormats.includes(declaredMime)) {
    return { ok: false, error: `Unsupported image format (${declaredMime}).` };
  }
  const b64 = match[2];
  const approxBytes = Math.floor((b64.length * 3) / 4);
  if (approxBytes > maxMb * 1024 * 1024) {
    return { ok: false, error: `Image exceeds maximum allowed size (${maxMb} MB).` };
  }
  if (approxBytes < 256) {
    return { ok: false, error: 'Image file appears empty or corrupted.' };
  }
  let bytes: Uint8Array;
  try {
    const buf = Buffer.from(b64, 'base64');
    bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  } catch {
    return { ok: false, error: 'Image encoding is corrupted.' };
  }
  if (bytes.length > maxMb * 1024 * 1024) {
    return { ok: false, error: `Image exceeds maximum allowed size (${maxMb} MB).` };
  }
  const detectedMime = detectImageMimeFromMagicBytes(bytes);
  if (!detectedMime || detectedMime !== declaredMime) {
    return { ok: false, error: 'Image file signature does not match its declared format.' };
  }
  return { ok: true, mime: detectedMime, byteLength: bytes.length };
}

/**
 * Strips data URLs, tokens, and long secrets from error strings before storing in admin logs.
 */
export function sanitizeEngineErrorText(raw: string): string {
  const cleaned = (raw || 'Engine error')
    .replace(/data:image\/[a-z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/gi, '[image-omitted]')
    .replace(/Bearer\s+[A-Za-z0-9._\-+=]+/gi, 'Bearer [redacted]')
    .replace(/[A-Za-z0-9+/]{64,}/g, '[redacted]')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  return cleaned.slice(0, 180) || 'Engine error';
}

export function canAccessSelfHostJob(jobSessionKey: string, callerSessionKey: string | null): boolean {
  if (!callerSessionKey || !jobSessionKey) return false;
  if (jobSessionKey.length !== callerSessionKey.length) return false;
  let diff = 0;
  for (let i = 0; i < jobSessionKey.length; i += 1) {
    diff |= jobSessionKey.charCodeAt(i) ^ callerSessionKey.charCodeAt(i);
  }
  return diff === 0;
}
