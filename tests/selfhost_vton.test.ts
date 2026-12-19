import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessSelfHostJob,
  detectImageMimeFromMagicBytes,
  sanitizeEngineErrorText,
  validateBase64ImageWithMagic,
  validateSelfHostEngineUrl,
} from '../src/lib/selfhostVtonValidation.ts';

test('validateSelfHostEngineUrl permits https tunnels and loopback http only', () => {
  assert.equal(validateSelfHostEngineUrl('https://suvari-gpu.trycloudflare.com/').normalized, 'https://suvari-gpu.trycloudflare.com');
  assert.equal(validateSelfHostEngineUrl('http://127.0.0.1:8010/').normalized, 'http://127.0.0.1:8010');
  assert.equal(validateSelfHostEngineUrl('http://localhost:8010').ok, true);

  // Blocks insecure remote HTTP, credentials, and metadata/link-local hosts
  assert.equal(validateSelfHostEngineUrl('http://example.com:8010').ok, false);
  assert.equal(validateSelfHostEngineUrl('https://user:pass@example.com').ok, false);
  assert.equal(validateSelfHostEngineUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateSelfHostEngineUrl('https://metadata.google.internal').ok, false);
  assert.equal(validateSelfHostEngineUrl('file:///etc/passwd').ok, false);
});

test('magic-byte validation accepts real JPEG/PNG/WebP and rejects spoofed MIME types', () => {
  const pngHeader = Buffer.alloc(512, 0);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(pngHeader, 0);
  assert.equal(detectImageMimeFromMagicBytes(pngHeader), 'image/png');
  assert.equal(validateBase64ImageWithMagic(`data:image/png;base64,${pngHeader.toString('base64')}`, 5).ok, true);
  // Spoofed as JPEG
  assert.equal(validateBase64ImageWithMagic(`data:image/jpeg;base64,${pngHeader.toString('base64')}`, 5).ok, false);

  const jpegHeader = Buffer.alloc(512, 0);
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]).copy(jpegHeader, 0);
  assert.equal(detectImageMimeFromMagicBytes(jpegHeader), 'image/jpeg');
  assert.equal(validateBase64ImageWithMagic(`data:image/jpeg;base64,${jpegHeader.toString('base64')}`, 5).ok, true);

  const webpHeader = Buffer.alloc(512, 0);
  Buffer.from('RIFF').copy(webpHeader, 0);
  Buffer.from('WEBP').copy(webpHeader, 8);
  assert.equal(detectImageMimeFromMagicBytes(webpHeader), 'image/webp');
  assert.equal(validateBase64ImageWithMagic(`data:image/webp;base64,${webpHeader.toString('base64')}`, 5).ok, true);

  // Oversize rejection
  const big = Buffer.alloc(2 * 1024 * 1024, 0);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(big, 0);
  assert.equal(validateBase64ImageWithMagic(`data:image/png;base64,${big.toString('base64')}`, 1).ok, false);
});

test('sanitizeEngineErrorText redacts base64 images, bearer tokens, and secrets', () => {
  const dirty = 'Failed Bearer supersecret123456 data:image/png;base64,AAAAABBBBBCCCCCDDDDD';
  const clean = sanitizeEngineErrorText(dirty);
  assert.ok(!clean.includes('supersecret123456'));
  assert.ok(!clean.includes('AAAAABBBBB'));
  assert.ok(clean.includes('[redacted]'));
  assert.ok(clean.includes('[image-omitted]'));
});

test('canAccessSelfHostJob strictly isolates results between customer sessions', () => {
  assert.equal(canAccessSelfHostJob('sv_aaaaaaaaaaaaaaaa', 'sv_aaaaaaaaaaaaaaaa'), true);
  assert.equal(canAccessSelfHostJob('sv_aaaaaaaaaaaaaaaa', 'sv_bbbbbbbbbbbbbbbb'), false);
  assert.equal(canAccessSelfHostJob('sv_aaaaaaaaaaaaaaaa', null), false);
});
