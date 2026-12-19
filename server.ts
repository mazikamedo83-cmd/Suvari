import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Request, Response } from 'express';
import {
  canAccessSelfHostJob,
  sanitizeEngineErrorText,
  validateBase64ImageWithMagic,
  validateSelfHostEngineUrl,
} from './src/lib/selfhostVtonValidation.ts';
import {
  DEFAULT_TRYONCLOUD_BASE,
  deleteTryOnCloudResult,
  EngineHealthStatus,
  fetchTryOnCloudCredits,
  getProviderMetadata,
  probeDemoSpaceHealth,
  probeTryOnCloudPublicStatus,
  runDemoIdmVton,
  runFashnCloudVton,
  runSelfHostedVton,
  runTryOnCloudVton,
  selectActiveProvider,
  TryOnProviderMode,
  validateTryOnCloudBaseUrl,
} from './src/lib/tryonProviders.ts';
import {
  clampInt,
  computeAuthoritativeDemoOrder,
  isSafeCmsMediaUrl,
  isSafeExternalLinkUrl,
  loadDemoCmsStore,
  pushDemoAudit,
  resetDemoCmsStore,
  sanitizeHexColor,
  saveDemoCmsStore,
  slugifyDemoText,
  toAdminDemoPayload,
  toPublicDemoPayload,
} from './src/lib/demoCmsStore.ts';
import {
  AdminRole,
  Category,
  MediaAsset,
  OrderStatus,
  ProductVariant,
  Promotion,
  ShippingZone,
} from './src/types/index.ts';
import { DemoAdminCredentialRecord, DemoBanner, DemoFooterLink, DemoProduct } from './src/types/demoCms.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

// Trial admin credential state held strictly in server memory (never hardcoded, never written to plaintext files).
interface ClaimedCredential {
  username: string;
  salt: string;
  hashHex: string;
}

interface SessionRecord {
  username: string;
  createdAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MIN_PASSWORD_LEN = 6;

let claimedCredential: ClaimedCredential | null = null;
const activeSessions = new Map<string, SessionRecord>();
const demoCustomerSessions = new Map<string, { customerId: string; email: string; createdAt: number }>();

function issueCustomerSession(customerId: string, email: string): string {
  const now = Date.now();
  for (const [tok, rec] of demoCustomerSessions.entries()) {
    if (now - rec.createdAt > SESSION_TTL_MS) demoCustomerSessions.delete(tok);
  }
  const token = crypto.randomBytes(32).toString('hex');
  demoCustomerSessions.set(token, { customerId, email, createdAt: now });
  return token;
}

function verifyCustomerSession(req: Request): { customerId: string; email: string } | null {
  const token = readBearerToken(req);
  if (!token) return null;
  const rec = demoCustomerSessions.get(token);
  if (!rec) return null;
  if (Date.now() - rec.createdAt > SESSION_TTL_MS) {
    demoCustomerSessions.delete(token);
    return null;
  }
  return rec;
}

function getDemoAdminRole(username: string): AdminRole {
  if (getEnvCredentials() && safeEqualText(username.toLowerCase(), getEnvCredentials()!.username.toLowerCase())) {
    return 'super_admin';
  }
  if (claimedCredential && safeEqualText(username.toLowerCase(), claimedCredential.username.toLowerCase())) {
    return 'super_admin';
  }
  try {
    const store = loadDemoCmsStore(__dirname);
    const match = store.admins.find((a) => a.active && a.username.toLowerCase() === username.toLowerCase());
    return match?.role || 'manager';
  } catch {
    return 'manager';
  }
}

// Simple per-IP attempt rate limiter to slow brute-force guesses on trial login.
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 10;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_ATTEMPTS) return false;
  entry.count += 1;
  return true;
}

function getEnvCredentials(): { username: string; password: string } | null {
  const envUser = (process.env.DEMO_ADMIN_USERNAME || '').trim();
  const envPass = process.env.DEMO_ADMIN_PASSWORD || '';
  if (envUser && envPass) {
    return { username: envUser, password: envPass };
  }
  return null;
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPassword(password: string, saltHex?: string): { salt: string; hashHex: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return { salt, hashHex: derived.toString('hex') };
}

function verifyPasswordHash(password: string, salt: string, expectedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function issueSession(username: string): string {
  const now = Date.now();
  for (const [tok, rec] of activeSessions.entries()) {
    if (now - rec.createdAt > SESSION_TTL_MS) {
      activeSessions.delete(tok);
    }
  }
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, { username, createdAt: now });
  return token;
}

function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return /^[a-f0-9]{64}$/i.test(token) ? token : null;
}

function verifySession(req: Request): SessionRecord | null {
  const token = readBearerToken(req);
  if (!token) return null;
  const rec = activeSessions.get(token);
  if (!rec) return null;
  if (Date.now() - rec.createdAt > SESSION_TTL_MS) {
    activeSessions.delete(token);
    return null;
  }
  return rec;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  const defaultJson = express.json({ limit: '64kb' });
  app.use((req, res, next) => {
    if (
      req.path === '/api/fashn/tryon' ||
      req.path === '/api/selfhost-tryon/run' ||
      req.path === '/api/tryon/run' ||
      req.path.startsWith('/api/demo-cms/admin/')
    ) {
      next();
      return;
    }
    defaultJson(req, res, next);
  });

  app.get('/api/trial-admin/status', (_req: Request, res: Response) => {
    const envConfigured = Boolean(getEnvCredentials());
    const store = loadDemoCmsStore(__dirname);
    const hasPersistedAdmin = store.admins.some((a) => a.active);
    res.json({
      envConfigured,
      claimed: Boolean(claimedCredential) || hasPersistedAdmin,
      needsSetup: !envConfigured && !claimedCredential && !hasPersistedAdmin,
    });
  });

  app.post('/api/trial-admin/claim', (req: Request, res: Response) => {
    const envCreds = getEnvCredentials();
    const store = loadDemoCmsStore(__dirname);
    const hasPersistedAdmin = store.admins.some((a) => a.active);
    if (envCreds || claimedCredential || hasPersistedAdmin) {
      res.status(409).json({ error: 'Trial admin credentials are already configured.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (username.length < 2 || username.length > 48 || /[\x00-\x1f\x7f]/.test(username)) {
      res.status(400).json({ error: 'Username must be between 2 and 48 characters.' });
      return;
    }
    if (password.length < MIN_PASSWORD_LEN || password.length > 128) {
      res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LEN} characters.` });
      return;
    }

    const { salt, hashHex } = hashPassword(password);
    claimedCredential = { username, salt, hashHex };
    const now = Date.now();
    const adminRec: DemoAdminCredentialRecord = {
      id: `adm-${now}`,
      username,
      displayName: username,
      role: 'super_admin',
      active: true,
      salt,
      hashHex,
      createdAt: now,
      updatedAt: now,
    };
    saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, admins: [adminRec, ...store.admins] }, username, 'admin.claimed', 'admin', adminRec.id, `Claimed owner admin account: ${username}`)
    );
    const token = issueSession(username);
    res.status(201).json({ token, username, role: 'super_admin' });
  });

  app.post('/api/trial-admin/login', (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const envCreds = getEnvCredentials();
    if (envCreds) {
      const userOk = safeEqualText(username.toLowerCase(), envCreds.username.toLowerCase());
      const passOk = safeEqualText(password, envCreds.password);
      if (userOk && passOk) {
        loginAttempts.delete(clientIp);
        const token = issueSession(envCreds.username);
        res.json({ token, username: envCreds.username, role: 'super_admin' });
        return;
      }
    }

    // Check persisted demo admin accounts (scrypt hashed)
    const store = loadDemoCmsStore(__dirname);
    const matchedAdmin = store.admins.find(
      (a) => a.active && a.username.toLowerCase() === username.toLowerCase()
    );
    if (matchedAdmin && verifyPasswordHash(password, matchedAdmin.salt, matchedAdmin.hashHex)) {
      loginAttempts.delete(clientIp);
      const token = issueSession(matchedAdmin.username);
      res.json({ token, username: matchedAdmin.username, role: matchedAdmin.role });
      return;
    }

    if (claimedCredential) {
      const userOk = safeEqualText(username.toLowerCase(), claimedCredential.username.toLowerCase());
      const passOk = verifyPasswordHash(password, claimedCredential.salt, claimedCredential.hashHex);
      if (userOk && passOk) {
        loginAttempts.delete(clientIp);
        const token = issueSession(claimedCredential.username);
        res.json({ token, username: claimedCredential.username, role: 'super_admin' });
        return;
      }
    }

    if (!envCreds && !claimedCredential && store.admins.length === 0) {
      res.status(409).json({ error: 'Trial admin account has not been set up yet.' });
      return;
    }

    res.status(401).json({ error: 'Invalid username or password.' });
  });

  app.get('/api/trial-admin/session', (req: Request, res: Response) => {
    const session = verifySession(req);
    if (!session) {
      res.status(401).json({ ok: false });
      return;
    }
    res.json({ ok: true, username: session.username });
  });

  app.post('/api/trial-admin/logout', (req: Request, res: Response) => {
    const token = readBearerToken(req);
    if (token) activeSessions.delete(token);
    res.json({ ok: true });
  });

  // =========================================================================
  // FASHN AI VIRTUAL TRY-ON PROXY (Server-side secret, privacy & quota guard)
  // =========================================================================
  interface TryOnSettingsState {
    enabled: boolean;
    modelName: 'tryon-v1.6' | 'tryon-max';
    mode: 'performance' | 'balanced' | 'quality';
    maxImageSizeMb: number;
    allowedFormats: string[];
    freeAttemptsPerCustomer: number;
    dailyGlobalLimit: number;
    requireAuth: boolean;
    allowSavingResults: boolean;
    retentionHours: number;
  }

  interface TryOnJobRecord {
    id: string;
    fashnId: string;
    sessionKey: string;
    productId: string;
    productName: string;
    colorName: string;
    category: 'tops' | 'bottoms' | 'one-pieces' | 'auto';
    status: 'starting' | 'in_queue' | 'processing' | 'completed' | 'failed' | 'cancelled';
    outputDataUrl?: string;
    errorMessage?: string;
    estimatedCredits: number;
    counted: boolean;
    createdAt: number;
    completedAt?: number;
  }

  const tryOnSettings: TryOnSettingsState = {
    enabled: true,
    modelName: 'tryon-v1.6',
    mode: 'balanced',
    maxImageSizeMb: 5,
    allowedFormats: ['image/jpeg', 'image/png', 'image/webp'],
    freeAttemptsPerCustomer: 3,
    dailyGlobalLimit: 100,
    requireAuth: false,
    allowSavingResults: true,
    retentionHours: 1,
  };

  const FASHN_BASE_URL = 'https://api.fashn.ai/v1';
  // DEMO_MODE defaults to true when unset so the storefront/admin run immediately without paid APIs.
  // Set DEMO_MODE=false in environment variables (or toggle via admin panel) once live keys are added.
  let demoMode: boolean = process.env.DEMO_MODE !== 'false';
  const tryOnJobs = new Map<string, TryOnJobRecord>();
  const completedAttemptsBySession = new Map<string, number>();
  const bonusAttemptsBySession = new Map<string, number>();
  const inFlightSessions = new Set<string>();
  const tryOnRateByIp = new Map<string, { count: number; resetAt: number }>();

  // =========================================================================
  // SELF-HOSTED FASHN VTON v1.5 ENGINE STATE (Additive — never blocks store)
  // =========================================================================
  interface SelfHostSettingsState {
    enabled: boolean;
    maxImageSizeMb: number;
    maxAttemptsPerCustomer: number;
    dailyGlobalLimit: number;
    retentionMinutes: number;
    allowSavingResults: boolean;
  }

  interface SelfHostJobRecord {
    id: string;
    sessionKey: string;
    productId: string;
    productName: string;
    colorName: string;
    category: 'tops' | 'bottoms' | 'one-pieces';
    status: 'completed' | 'failed' | 'deleted';
    outputDataUrl?: string;
    errorCode?: string;
    durationMs?: number;
    createdAt: number;
    expiresAt: number;
  }

  interface SelfHostErrorEntry {
    at: number;
    code: string;
    message: string;
  }

  const selfHostSettings: SelfHostSettingsState = {
    enabled: true,
    maxImageSizeMb: 5,
    maxAttemptsPerCustomer: 5,
    dailyGlobalLimit: 100,
    retentionMinutes: 30,
    allowSavingResults: true,
  };

  const selfHostJobs = new Map<string, SelfHostJobRecord>();
  const selfHostAttemptsBySession = new Map<string, number>();
  const selfHostInFlight = new Set<string>();
  const selfHostRateByIp = new Map<string, { count: number; resetAt: number }>();
  const selfHostErrorLog: SelfHostErrorEntry[] = [];
  let selfHostLastHealth: {
    checkedAt: number;
    reachable: boolean;
    gpuAvailable: boolean;
    gpuName: string | null;
    vramTotalMb: number;
    vramFreeMb: number;
    modelLoaded: boolean;
    loadError: string | null;
  } = {
    checkedAt: 0,
    reachable: false,
    gpuAvailable: false,
    gpuName: null,
    vramTotalMb: 0,
    vramFreeMb: 0,
    modelLoaded: false,
    loadError: null,
  };

  function getAppConfigPayload() {
    const fashnConfigured = Boolean((process.env.FASHN_API_KEY || '').trim());
    const selfHostUrlCheck = validateSelfHostEngineUrl(process.env.VTON_SELFHOST_URL || '');
    const selfHostTokenOk = (process.env.VTON_SELFHOST_TOKEN || '').trim().length >= 16;
    const selfHostConfigured = selfHostUrlCheck.ok && selfHostTokenOk;
    const activeProvider = selectActiveProvider({
      providerMode: process.env.VTON_PROVIDER,
      selfHostUrl: process.env.VTON_SELFHOST_URL,
      selfHostToken: process.env.VTON_SELFHOST_TOKEN,
      fashnApiKey: process.env.FASHN_API_KEY,
      demoMode,
    });
    const waApiConfigured = Boolean((process.env.WHATSAPP_API_URL || '').trim() && (process.env.WHATSAPP_API_TOKEN || '').trim());
    const smsApiConfigured = Boolean((process.env.SMS_API_URL || '').trim() && (process.env.SMS_API_TOKEN || '').trim());
    return {
      demoMode,
      activeProvider,
      fashnConfigured,
      selfHostConfigured,
      virtualTryOnLive: unifiedTryOnSettings.enabled,
      whatsappMode: !demoMode && waApiConfigured ? ('api' as const) : ('wa.me' as const),
      smsEnabled: !demoMode && smsApiConfigured,
    };
  }

  // Unified Provider state (independent from UI — switchable via VTON_PROVIDER env var or admin override)
  interface UnifiedTryOnJob {
    id: string;
    sessionKey: string;
    provider: string;
    productId: string;
    productName: string;
    colorName: string;
    sizeLabel: string;
    status: 'completed' | 'failed' | 'deleted';
    outputDataUrl?: string;
    externalResultId?: string;
    creditWasFree?: boolean;
    errorCode?: string;
    durationMs?: number;
    createdAt: number;
    expiresAt: number;
  }

  const getVtonDemoMode = (): boolean => {
    const raw = (process.env.VTON_DEMO_MODE ?? '').trim().toLowerCase();
    if (raw === 'false' || raw === '0') return false;
    if (raw === 'true' || raw === '1') return true;
    return demoMode;
  };

  const getVtonApiKey = (): string => (process.env.VTON_API_KEY || process.env.TRYONCLOUD_API_KEY || '').trim();
  const getVtonBaseUrl = (): string => (process.env.VTON_API_BASE_URL || DEFAULT_TRYONCLOUD_BASE).trim();
  const getEnvVtonFreeLimit = (): number => {
    const n = Number.parseInt(process.env.VTON_FREE_LIMIT || '10', 10);
    return Number.isFinite(n) && n > 0 ? Math.min(2000, n) : 10;
  };

  const unifiedTryOnSettings: {
    enabled: boolean;
    providerOverride: TryOnProviderMode;
    safeStopOnQuota: boolean;
    maxAttemptsPerCustomer: number;
    dailyGlobalLimit: number;
    maxImageSizeMb: number;
    retentionMinutes: number;
    allowSavingResults: boolean;
  } = {
    enabled: true,
    providerOverride: 'auto',
    safeStopOnQuota: true,
    maxAttemptsPerCustomer: Math.min(5, getEnvVtonFreeLimit()),
    dailyGlobalLimit: Math.min(60, getEnvVtonFreeLimit()),
    maxImageSizeMb: 5,
    retentionMinutes: 30,
    allowSavingResults: true,
  };

  const unifiedJobs = new Map<string, UnifiedTryOnJob>();
  const unifiedAttemptsBySession = new Map<string, number>();
  const unifiedInFlight = new Set<string>();
  const unifiedRateByIp = new Map<string, { count: number; resetAt: number }>();
  const unifiedErrorLog: Array<{ at: number; provider: string; code: string; message: string }> = [];
  let lastDemoStatus: { checkedAt: number; status: EngineHealthStatus } = { checkedAt: 0, status: 'disconnected' };
  let lastTryOnCloudStatus: {
    checkedAt: number;
    status: EngineHealthStatus;
    p50Ms: number | null;
    p90Ms: number | null;
    successRate: number | null;
  } = { checkedAt: 0, status: 'disconnected', p50Ms: null, p90Ms: null, successRate: null };

  app.get('/api/app/config', (_req: Request, res: Response) => {
    res.json(getAppConfigPayload());
  });

  app.post('/api/admin/app/config', (req: Request, res: Response) => {
    const session = verifySession(req);
    if (!session) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    if (typeof req.body?.demoMode === 'boolean') {
      demoMode = req.body.demoMode;
    }
    res.json({ ok: true, ...getAppConfigPayload() });
  });

  let fashnLastSuccessAt: number | null = null;
  let fashnLastError: string | null = null;

  function getFashnApiKey(): string {
    return (process.env.FASHN_API_KEY || '').trim();
  }

  function readSessionKey(req: Request): string | null {
    const raw = req.headers['x-suvari-session'];
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!/^[a-zA-Z0-9_-]{16,80}$/.test(value)) return null;
    return value;
  }

  function checkTryOnRate(ip: string): boolean {
    const now = Date.now();
    const entry = tryOnRateByIp.get(ip);
    if (!entry || now > entry.resetAt) {
      tryOnRateByIp.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= 20) return false;
    entry.count += 1;
    return true;
  }

  function sweepExpiredTryOnOutputs(): void {
    const ttlMs = Math.max(15 * 60_000, tryOnSettings.retentionHours * 3600_000);
    const now = Date.now();
    for (const job of tryOnJobs.values()) {
      if (job.outputDataUrl && now - (job.completedAt || job.createdAt) > ttlMs) {
        job.outputDataUrl = undefined;
      }
    }
  }

  function getSessionQuota(sessionKey: string | null): { used: number; limit: number; remaining: number } {
    const baseLimit = tryOnSettings.freeAttemptsPerCustomer;
    if (!sessionKey) {
      return { used: 0, limit: baseLimit, remaining: baseLimit };
    }
    const used = completedAttemptsBySession.get(sessionKey) || 0;
    const bonus = bonusAttemptsBySession.get(sessionKey) || 0;
    const limit = baseLimit + bonus;
    return { used, limit, remaining: Math.max(0, limit - used) };
  }

  function getDailyJobCount(): number {
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const startMs = dayStart.getTime();
    let count = 0;
    for (const j of tryOnJobs.values()) {
      if (j.createdAt >= startMs && j.status !== 'failed' && j.status !== 'cancelled') count += 1;
    }
    return count;
  }

  function isSafeExternalHttpsUrl(rawUrl: string): boolean {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        !host ||
        host === 'localhost' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        host === '::1' ||
        host.startsWith('fc') ||
        host.startsWith('fd') ||
        host.startsWith('fe80')
      ) {
        return false;
      }
      if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
        return false;
      }
      const m172 = /^172\.(\d+)\./.exec(host);
      if (m172) {
        const oct = Number(m172[1]);
        if (oct >= 16 && oct <= 31) return false;
      }
      if (/^0\./.test(host)) return false;
      return true;
    } catch {
      return false;
    }
  }

  function validateImageDataUrl(dataUrl: string, maxMb: number, allowed: string[]): { ok: boolean; error?: string } {
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      return { ok: false, error: 'Image must be a valid JPEG, PNG, or WebP upload.' };
    }
    const mime = match[1];
    if (!allowed.includes(mime)) {
      return { ok: false, error: `Unsupported image format (${mime}). Allowed: ${allowed.join(', ')}.` };
    }
    const approxBytes = Math.floor((match[2].length * 3) / 4);
    if (approxBytes > maxMb * 1024 * 1024) {
      return { ok: false, error: `Image exceeds maximum allowed size (${maxMb} MB).` };
    }
    if (approxBytes < 256) {
      return { ok: false, error: 'Image file appears empty or corrupted.' };
    }
    return { ok: true };
  }

  function resolveGarmentImageForFashn(garmentInput: string, maxMb: number, allowed: string[]): { ok: boolean; value?: string; error?: string } {
    if (garmentInput.startsWith('data:image/')) {
      const check = validateImageDataUrl(garmentInput, maxMb, allowed);
      if (!check.ok) return { ok: false, error: check.error };
      return { ok: true, value: garmentInput };
    }
    if (garmentInput.startsWith('https://')) {
      if (!isSafeExternalHttpsUrl(garmentInput)) {
        return { ok: false, error: 'Garment image URL is not allowed.' };
      }
      return { ok: true, value: garmentInput };
    }
    if (garmentInput.startsWith('/src/assets/images/') || garmentInput.startsWith('/assets/')) {
      const baseDir = garmentInput.startsWith('/src/assets/images/')
        ? path.resolve(__dirname, 'src', 'assets', 'images')
        : path.resolve(__dirname, 'public', 'assets');
      const relPart = garmentInput.startsWith('/src/assets/images/')
        ? garmentInput.slice('/src/assets/images/'.length)
        : garmentInput.slice('/assets/'.length);
      const resolved = path.resolve(baseDir, relPart);
      if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
        return { ok: false, error: 'Selected garment image could not be found on server.' };
      }
      const ext = path.extname(resolved).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : '';
      if (!mime) return { ok: false, error: 'Unsupported garment image file type.' };
      const buf = fs.readFileSync(resolved);
      if (buf.length > maxMb * 1024 * 1024) {
        return { ok: false, error: 'Garment image exceeds maximum size.' };
      }
      return { ok: true, value: `data:${mime};base64,${buf.toString('base64')}` };
    }
    return { ok: false, error: 'Unsupported garment image reference.' };
  }

  function estimateCreditsForSettings(model: string, mode: string): number {
    if (model === 'tryon-max') return 2;
    return mode === 'quality' ? 1 : 1;
  }

  app.get('/api/fashn/status', (req: Request, res: Response) => {
    sweepExpiredTryOnOutputs();
    const sessionKey = readSessionKey(req);
    const configured = Boolean(getFashnApiKey());
    const quota = getSessionQuota(sessionKey);
    res.json({
      demoMode,
      configured,
      enabled: tryOnSettings.enabled,
      whatsappMode: getAppConfigPayload().whatsappMode,
      smsEnabled: getAppConfigPayload().smsEnabled,
      modelName: tryOnSettings.modelName,
      mode: tryOnSettings.mode,
      maxImageSizeMb: tryOnSettings.maxImageSizeMb,
      allowedFormats: tryOnSettings.allowedFormats,
      allowSavingResults: tryOnSettings.allowSavingResults,
      retentionHours: tryOnSettings.retentionHours,
      freeAttemptsPerCustomer: tryOnSettings.freeAttemptsPerCustomer,
      usedAttempts: quota.used,
      attemptLimit: quota.limit,
      remainingAttempts: quota.remaining,
    });
  });

  app.post('/api/fashn/tryon', express.json({ limit: '16mb' }), async (req: Request, res: Response) => {
    sweepExpiredTryOnOutputs();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkTryOnRate(clientIp)) {
      res.status(429).json({ error: 'Too many virtual try-on requests. Please wait a minute.' });
      return;
    }

    const sessionKey = readSessionKey(req);
    if (!sessionKey) {
      res.status(400).json({ error: 'Missing valid session identifier.' });
      return;
    }

    if (!tryOnSettings.enabled) {
      res.status(503).json({ error: 'Virtual try-on is temporarily paused by the store administrator.' });
      return;
    }

    const apiKey = getFashnApiKey();
    if (demoMode || !apiKey) {
      res.status(503).json({
        code: demoMode ? 'DEMO_MODE_UNAVAILABLE' : 'FASHN_NOT_CONFIGURED',
        error: demoMode
          ? 'Live AI Virtual Try-On is temporarily unavailable in DEMO mode. No fake image is generated.'
          : 'FASHN AI Virtual Try-On is not connected yet because FASHN_API_KEY is not configured on the server.',
      });
      return;
    }

    if (req.body?.consent !== true) {
      res.status(400).json({ error: 'Explicit privacy and image-processing consent is required.' });
      return;
    }

    if (inFlightSessions.has(sessionKey)) {
      res.status(409).json({ error: 'A virtual try-on generation is already running for your session.' });
      return;
    }

    const quota = getSessionQuota(sessionKey);
    if (quota.remaining <= 0) {
      res.status(403).json({
        code: 'QUOTA_EXCEEDED',
        error: `You have reached your ${quota.limit} completed virtual try-on attempts. Contact SUVARI for additional access.`,
      });
      return;
    }

    if (getDailyJobCount() >= tryOnSettings.dailyGlobalLimit) {
      res.status(429).json({ error: 'Daily virtual try-on capacity has been reached. Please try again tomorrow.' });
      return;
    }

    const personImage = typeof req.body?.personImage === 'string' ? req.body.personImage.trim() : '';
    const garmentImageRaw = typeof req.body?.garmentImage === 'string' ? req.body.garmentImage.trim() : '';
    const productId = typeof req.body?.productId === 'string' ? req.body.productId.slice(0, 80) : '';
    const productName = typeof req.body?.productName === 'string' ? req.body.productName.slice(0, 120) : 'SUVARI Suit';
    const colorName = typeof req.body?.colorName === 'string' ? req.body.colorName.slice(0, 60) : 'Default';
    const categoryRaw = typeof req.body?.category === 'string' ? req.body.category : 'auto';
    const category: TryOnJobRecord['category'] =
      categoryRaw === 'tops' || categoryRaw === 'bottoms' || categoryRaw === 'one-pieces' ? categoryRaw : 'auto';

    const personCheck = validateImageDataUrl(personImage, tryOnSettings.maxImageSizeMb, tryOnSettings.allowedFormats);
    if (!personCheck.ok) {
      res.status(400).json({ error: personCheck.error });
      return;
    }

    const garmentCheck = resolveGarmentImageForFashn(garmentImageRaw, tryOnSettings.maxImageSizeMb, tryOnSettings.allowedFormats);
    if (!garmentCheck.ok || !garmentCheck.value) {
      res.status(400).json({ error: garmentCheck.error || 'Invalid garment reference image.' });
      return;
    }

    inFlightSessions.add(sessionKey);
    try {
      const payload =
        tryOnSettings.modelName === 'tryon-max'
          ? {
              model_name: 'tryon-max',
              inputs: {
                model_image: personImage,
                product_image: garmentCheck.value,
                category,
                nsfw_filter: true,
                return_base64: true,
              },
            }
          : {
              model_name: 'tryon-v1.6',
              inputs: {
                model_image: personImage,
                garment_image: garmentCheck.value,
                category,
                mode: tryOnSettings.mode,
                return_base64: true,
              },
            };

      const upstream = await fetch(`${FASHN_BASE_URL}/run`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000),
      });

      const body = (await upstream.json().catch(() => ({}))) as { id?: string; error?: unknown };
      if (!upstream.ok || !body.id) {
        const errText =
          typeof body.error === 'string'
            ? body.error
            : upstream.status === 402
              ? 'Insufficient FASHN AI credits.'
              : upstream.status === 429
                ? 'FASHN AI rate limit reached. Please retry shortly.'
                : `FASHN AI request failed (${upstream.status}).`;
        fashnLastError = errText;
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({ error: errText });
        return;
      }

      const jobId = `job-${crypto.randomBytes(12).toString('hex')}`;
      const job: TryOnJobRecord = {
        id: jobId,
        fashnId: body.id,
        sessionKey,
        productId,
        productName,
        colorName,
        category,
        status: 'in_queue',
        estimatedCredits: estimateCreditsForSettings(tryOnSettings.modelName, tryOnSettings.mode),
        counted: false,
        createdAt: Date.now(),
      };
      tryOnJobs.set(jobId, job);

      res.status(202).json({
        jobId,
        status: job.status,
        remainingAttempts: quota.remaining,
      });
    } catch (err) {
      const msg = err instanceof Error && err.name === 'TimeoutError'
        ? 'FASHN AI submission timed out. Please try again.'
        : 'Unable to reach FASHN AI service right now.';
      fashnLastError = msg;
      res.status(502).json({ error: msg });
    } finally {
      inFlightSessions.delete(sessionKey);
    }
  });

  app.get('/api/fashn/tryon/:jobId', async (req: Request, res: Response) => {
    sweepExpiredTryOnOutputs();
    const sessionKey = readSessionKey(req);
    const job = tryOnJobs.get(req.params.jobId);
    if (!job || !sessionKey || job.sessionKey !== sessionKey) {
      res.status(404).json({ error: 'Try-on job not found.' });
      return;
    }

    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
      const quota = getSessionQuota(sessionKey);
      res.json({
        jobId: job.id,
        status: job.status,
        outputImage: job.outputDataUrl || null,
        error: job.errorMessage || null,
        remainingAttempts: quota.remaining,
      });
      return;
    }

    const apiKey = getFashnApiKey();
    if (!apiKey) {
      res.status(503).json({ error: 'FASHN AI API key is no longer configured.' });
      return;
    }

    try {
      const upstream = await fetch(`${FASHN_BASE_URL}/status/${encodeURIComponent(job.fashnId)}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(20_000),
      });
      const data = (await upstream.json().catch(() => ({}))) as {
        status?: TryOnJobRecord['status'];
        output?: string[];
        error?: { message?: string } | string | null;
      };

      if (!upstream.ok) {
        res.status(502).json({ error: `Unable to check generation status (${upstream.status}).` });
        return;
      }

      if (data.status === 'completed' && Array.isArray(data.output) && data.output[0]) {
        job.status = 'completed';
        job.outputDataUrl = data.output[0];
        job.completedAt = Date.now();
        fashnLastSuccessAt = Date.now();
        if (!job.counted) {
          job.counted = true;
          completedAttemptsBySession.set(sessionKey, (completedAttemptsBySession.get(sessionKey) || 0) + 1);
        }
      } else if (data.status === 'failed') {
        job.status = 'failed';
        job.errorMessage =
          typeof data.error === 'string'
            ? data.error
            : data.error && typeof data.error.message === 'string'
              ? data.error.message
              : 'Virtual try-on generation failed.';
        fashnLastError = job.errorMessage;
      } else if (data.status === 'starting' || data.status === 'in_queue' || data.status === 'processing') {
        job.status = data.status;
      }

      const quota = getSessionQuota(sessionKey);
      res.json({
        jobId: job.id,
        status: job.status,
        outputImage: job.outputDataUrl || null,
        error: job.errorMessage || null,
        remainingAttempts: quota.remaining,
      });
    } catch {
      res.status(502).json({ error: 'Network error while polling FASHN AI status.' });
    }
  });

  app.delete('/api/fashn/tryon/:jobId', (req: Request, res: Response) => {
    const sessionKey = readSessionKey(req);
    const job = tryOnJobs.get(req.params.jobId);
    if (!job || !sessionKey || job.sessionKey !== sessionKey) {
      res.status(404).json({ error: 'Try-on job not found.' });
      return;
    }
    job.outputDataUrl = undefined;
    job.status = 'cancelled';
    res.json({ ok: true });
  });

  app.get('/api/admin/fashn/status', async (req: Request, res: Response) => {
    const session = verifySession(req);
    if (!session) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }

    const apiKey = getFashnApiKey();
    let credits: { total: number; subscription?: number; on_demand?: number } | null = null;
    let creditsError: string | null = null;

    if (apiKey) {
      try {
        const cr = await fetch(`${FASHN_BASE_URL}/credits`, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(10_000),
        });
        if (cr.ok) {
          const payload = (await cr.json()) as { credits?: { total: number; subscription?: number; on_demand?: number } };
          credits = payload.credits ?? null;
        } else {
          creditsError = `Credits lookup returned status ${cr.status}.`;
        }
      } catch {
        creditsError = 'Unable to reach FASHN AI credits endpoint.';
      }
    }

    const jobs = Array.from(tryOnJobs.values()).sort((a, b) => b.createdAt - a.createdAt);
    const completedCount = jobs.filter((j) => j.status === 'completed').length;
    const failedCount = jobs.filter((j) => j.status === 'failed').length;
    const estimatedCreditsConsumed = jobs
      .filter((j) => j.status === 'completed')
      .reduce((s, j) => s + j.estimatedCredits, 0);

    res.json({
      demoMode,
      whatsappMode: getAppConfigPayload().whatsappMode,
      smsEnabled: getAppConfigPayload().smsEnabled,
      configured: Boolean(apiKey),
      settings: tryOnSettings,
      credits,
      creditsError,
      lastSuccessAt: fashnLastSuccessAt,
      lastError: fashnLastError,
      stats: {
        totalJobs: jobs.length,
        completedCount,
        failedCount,
        todayCount: getDailyJobCount(),
        estimatedCreditsConsumed,
      },
      recentJobs: jobs.slice(0, 50).map((j) => ({
        id: j.id,
        fashnId: j.fashnId,
        sessionKey: `${j.sessionKey.slice(0, 8)}...`,
        fullSessionKey: j.sessionKey,
        productId: j.productId,
        productName: j.productName,
        colorName: j.colorName,
        status: j.status,
        errorMessage: j.errorMessage,
        estimatedCredits: j.estimatedCredits,
        createdAt: j.createdAt,
        completedAt: j.completedAt,
      })),
    });
  });

  app.post('/api/admin/fashn/settings', (req: Request, res: Response) => {
    const session = verifySession(req);
    if (!session) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }

    const b = req.body || {};
    if (typeof b.enabled === 'boolean') tryOnSettings.enabled = b.enabled;
    if (b.modelName === 'tryon-v1.6' || b.modelName === 'tryon-max') tryOnSettings.modelName = b.modelName;
    if (b.mode === 'performance' || b.mode === 'balanced' || b.mode === 'quality') tryOnSettings.mode = b.mode;
    if (typeof b.maxImageSizeMb === 'number' && Number.isFinite(b.maxImageSizeMb)) {
      tryOnSettings.maxImageSizeMb = Math.min(10, Math.max(1, Math.round(b.maxImageSizeMb)));
    }
    if (typeof b.freeAttemptsPerCustomer === 'number' && Number.isFinite(b.freeAttemptsPerCustomer)) {
      tryOnSettings.freeAttemptsPerCustomer = Math.min(50, Math.max(0, Math.round(b.freeAttemptsPerCustomer)));
    }
    if (typeof b.dailyGlobalLimit === 'number' && Number.isFinite(b.dailyGlobalLimit)) {
      tryOnSettings.dailyGlobalLimit = Math.min(5000, Math.max(1, Math.round(b.dailyGlobalLimit)));
    }
    if (typeof b.allowSavingResults === 'boolean') tryOnSettings.allowSavingResults = b.allowSavingResults;
    if (typeof b.retentionHours === 'number' && Number.isFinite(b.retentionHours)) {
      tryOnSettings.retentionHours = Math.min(72, Math.max(1, Math.round(b.retentionHours)));
    }
    res.json({ ok: true, settings: tryOnSettings });
  });

  app.post('/api/admin/fashn/grant-attempts', (req: Request, res: Response) => {
    const session = verifySession(req);
    if (!session) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    const targetSession = typeof req.body?.sessionKey === 'string' ? req.body.sessionKey.trim() : '';
    const extra = Number(req.body?.extraAttempts) || 0;
    if (!/^[a-zA-Z0-9_-]{16,80}$/.test(targetSession) || extra < 1 || extra > 20) {
      res.status(400).json({ error: 'Provide a valid session key and extraAttempts between 1 and 20.' });
      return;
    }
    bonusAttemptsBySession.set(targetSession, (bonusAttemptsBySession.get(targetSession) || 0) + Math.round(extra));
    res.json({ ok: true, bonus: bonusAttemptsBySession.get(targetSession) });
  });

  // =========================================================================
  // SELF-HOSTED FASHN VTON v1.5 PROXY ROUTES (Zero paid API, strict privacy)
  // =========================================================================
  function recordSelfHostError(code: string, rawMessage: string): void {
    selfHostErrorLog.unshift({
      at: Date.now(),
      code: code.slice(0, 40),
      message: sanitizeEngineErrorText(rawMessage),
    });
    if (selfHostErrorLog.length > 25) {
      selfHostErrorLog.length = 25;
    }
  }

  function sweepExpiredSelfHostResults(): void {
    const now = Date.now();
    for (const [id, job] of selfHostJobs.entries()) {
      if (job.outputDataUrl && now > job.expiresAt) {
        job.outputDataUrl = undefined;
      }
      if (now - job.createdAt > 24 * 3600_000) {
        selfHostJobs.delete(id);
      }
    }
  }

  function checkSelfHostRate(ip: string): boolean {
    const now = Date.now();
    const entry = selfHostRateByIp.get(ip);
    if (!entry || now > entry.resetAt) {
      selfHostRateByIp.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= 12) return false;
    entry.count += 1;
    return true;
  }

  function getSelfHostDailyCount(): number {
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const startMs = dayStart.getTime();
    let count = 0;
    for (const j of selfHostJobs.values()) {
      if (j.createdAt >= startMs && j.status === 'completed') count += 1;
    }
    return count;
  }

  function getSelfHostConfig() {
    const urlCheck = validateSelfHostEngineUrl(process.env.VTON_SELFHOST_URL || '');
    const token = (process.env.VTON_SELFHOST_TOKEN || '').trim();
    const tokenValid = token.length >= 16;
    return {
      configured: urlCheck.ok && tokenValid,
      urlOk: urlCheck.ok,
      urlError: urlCheck.ok ? null : urlCheck.error || null,
      tokenValid,
      baseUrl: urlCheck.ok ? urlCheck.normalized! : '',
      token: tokenValid ? token : '',
    };
  }

  async function probeSelfHostHealth(force = false) {
    const cfg = getSelfHostConfig();
    if (!cfg.configured) {
      selfHostLastHealth = {
        checkedAt: Date.now(),
        reachable: false,
        gpuAvailable: false,
        gpuName: null,
        vramTotalMb: 0,
        vramFreeMb: 0,
        modelLoaded: false,
        loadError: null,
      };
      return selfHostLastHealth;
    }
    if (!force && Date.now() - selfHostLastHealth.checkedAt < 15_000) {
      return selfHostLastHealth;
    }
    try {
      const resp = await fetch(`${cfg.baseUrl}/health`, {
        headers: { Authorization: `Bearer ${cfg.token}` },
        signal: AbortSignal.timeout(4_000),
      });
      if (!resp.ok) {
        selfHostLastHealth = {
          checkedAt: Date.now(),
          reachable: false,
          gpuAvailable: false,
          gpuName: null,
          vramTotalMb: 0,
          vramFreeMb: 0,
          modelLoaded: false,
          loadError: `Engine health check returned HTTP ${resp.status}.`,
        };
        return selfHostLastHealth;
      }
      const data = (await resp.json().catch(() => ({}))) as {
        gpuAvailable?: boolean;
        gpuName?: string | null;
        vramTotalMb?: number;
        vramFreeMb?: number;
        modelLoaded?: boolean;
        loadError?: string | null;
      };
      selfHostLastHealth = {
        checkedAt: Date.now(),
        reachable: true,
        gpuAvailable: Boolean(data.gpuAvailable),
        gpuName: typeof data.gpuName === 'string' ? data.gpuName.slice(0, 80) : null,
        vramTotalMb: typeof data.vramTotalMb === 'number' ? data.vramTotalMb : 0,
        vramFreeMb: typeof data.vramFreeMb === 'number' ? data.vramFreeMb : 0,
        modelLoaded: Boolean(data.modelLoaded),
        loadError: typeof data.loadError === 'string' ? sanitizeEngineErrorText(data.loadError) : null,
      };
    } catch {
      selfHostLastHealth = {
        checkedAt: Date.now(),
        reachable: false,
        gpuAvailable: false,
        gpuName: null,
        vramTotalMb: 0,
        vramFreeMb: 0,
        modelLoaded: false,
        loadError: 'Unable to reach local self-hosted GPU engine.',
      };
    }
    return selfHostLastHealth;
  }

  app.get('/api/selfhost-tryon/status', async (req: Request, res: Response) => {
    sweepExpiredSelfHostResults();
    const sessionKey = readSessionKey(req);
    const cfg = getSelfHostConfig();
    const health = cfg.configured ? await probeSelfHostHealth(false) : selfHostLastHealth;
    const used = sessionKey ? selfHostAttemptsBySession.get(sessionKey) || 0 : 0;
    const limit = selfHostSettings.maxAttemptsPerCustomer;
    res.json({
      engine: 'fashn-vton-1.5',
      configured: cfg.configured,
      enabled: selfHostSettings.enabled,
      reachable: cfg.configured ? health.reachable : false,
      gpuAvailable: cfg.configured ? health.gpuAvailable : false,
      modelLoaded: cfg.configured ? health.modelLoaded : false,
      ready: cfg.configured && selfHostSettings.enabled && health.reachable && health.gpuAvailable,
      hostHasGpu: false,
      maxImageSizeMb: selfHostSettings.maxImageSizeMb,
      allowedFormats: ['image/jpeg', 'image/png', 'image/webp'],
      retentionMinutes: selfHostSettings.retentionMinutes,
      allowSavingResults: selfHostSettings.allowSavingResults,
      usedAttempts: used,
      attemptLimit: limit,
      remainingAttempts: Math.max(0, limit - used),
      licenseNotice: {
        core: 'Apache-2.0 (fashn-vton-1.5, DWPose, YOLOX)',
        parserWarning: 'fashn-human-parser inherits NVIDIA Source Code License (non-commercial research only)',
      },
    });
  });

  app.post('/api/selfhost-tryon/run', express.json({ limit: '16mb' }), async (req: Request, res: Response) => {
    sweepExpiredSelfHostResults();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkSelfHostRate(clientIp)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute before trying again.' });
      return;
    }

    const sessionKey = readSessionKey(req);
    if (!sessionKey) {
      res.status(400).json({ error: 'Missing valid session identifier.' });
      return;
    }

    if (!selfHostSettings.enabled) {
      res.status(503).json({ code: 'ENGINE_DISABLED', error: 'Self-hosted AI Virtual Try-On is currently paused by the administrator.' });
      return;
    }

    const cfg = getSelfHostConfig();
    if (!cfg.configured) {
      res.status(503).json({
        code: 'SELFHOST_NOT_CONNECTED',
        error: 'Local GPU engine (FASHN VTON v1.5) is not connected yet. No fake image is generated.',
      });
      return;
    }

    if (req.body?.consent !== true) {
      res.status(400).json({ error: 'Explicit consent is required before processing your photo.' });
      return;
    }

    if (selfHostInFlight.has(sessionKey)) {
      res.status(409).json({ error: 'A try-on generation is already running for your session.' });
      return;
    }

    const used = selfHostAttemptsBySession.get(sessionKey) || 0;
    if (used >= selfHostSettings.maxAttemptsPerCustomer) {
      res.status(403).json({
        code: 'QUOTA_EXCEEDED',
        error: `You have reached the limit of ${selfHostSettings.maxAttemptsPerCustomer} virtual try-on attempts.`,
      });
      return;
    }

    if (getSelfHostDailyCount() >= selfHostSettings.dailyGlobalLimit) {
      res.status(429).json({ error: 'Daily virtual try-on capacity has been reached. Please try again tomorrow.' });
      return;
    }

    const personImage = typeof req.body?.personImage === 'string' ? req.body.personImage.trim() : '';
    const garmentImageRaw = typeof req.body?.garmentImage === 'string' ? req.body.garmentImage.trim() : '';
    const productId = typeof req.body?.productId === 'string' ? req.body.productId.slice(0, 80) : '';
    const productName = typeof req.body?.productName === 'string' ? req.body.productName.slice(0, 120) : 'SUVARI Suit';
    const colorName = typeof req.body?.colorName === 'string' ? req.body.colorName.slice(0, 60) : 'Default';
    const categoryRaw = typeof req.body?.category === 'string' ? req.body.category : 'tops';
    const category: SelfHostJobRecord['category'] =
      categoryRaw === 'bottoms' || categoryRaw === 'one-pieces' ? categoryRaw : 'tops';
    const garmentPhotoType = req.body?.garmentPhotoType === 'flat-lay' ? 'flat-lay' : 'model';

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    const personCheck = validateBase64ImageWithMagic(personImage, selfHostSettings.maxImageSizeMb, allowed);
    if (!personCheck.ok) {
      res.status(400).json({ error: personCheck.error });
      return;
    }

    const garmentCheck = resolveGarmentImageForFashn(garmentImageRaw, selfHostSettings.maxImageSizeMb, allowed);
    if (!garmentCheck.ok || !garmentCheck.value) {
      res.status(400).json({ error: garmentCheck.error || 'Invalid garment image reference.' });
      return;
    }

    selfHostInFlight.add(sessionKey);
    const jobId = `sh-${crypto.randomBytes(12).toString('hex')}`;
    const now = Date.now();
    try {
      const upstream = await fetch(`${cfg.baseUrl}/v1/tryon`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personImage,
          garmentImage: garmentCheck.value,
          category,
          garmentPhotoType,
        }),
        signal: AbortSignal.timeout(120_000),
      });

      const body = (await upstream.json().catch(() => ({}))) as {
        outputImage?: string;
        durationMs?: number;
        detail?: string;
      };

      if (!upstream.ok || !body.outputImage || !body.outputImage.startsWith('data:image/')) {
        const msg = sanitizeEngineErrorText(body.detail || `Engine returned HTTP ${upstream.status}.`);
        recordSelfHostError(`HTTP_${upstream.status}`, msg);
        selfHostJobs.set(jobId, {
          id: jobId,
          sessionKey,
          productId,
          productName,
          colorName,
          category,
          status: 'failed',
          errorCode: `HTTP_${upstream.status}`,
          createdAt: now,
          expiresAt: now,
        });
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({ error: msg });
        return;
      }

      const outputCheck = validateBase64ImageWithMagic(body.outputImage, 10, allowed);
      if (!outputCheck.ok) {
        recordSelfHostError('INVALID_OUTPUT', 'Engine returned an invalid output image payload.');
        res.status(502).json({ error: 'Engine returned an invalid image output.' });
        return;
      }

      const expiresAt = now + selfHostSettings.retentionMinutes * 60_000;
      selfHostJobs.set(jobId, {
        id: jobId,
        sessionKey,
        productId,
        productName,
        colorName,
        category,
        status: 'completed',
        outputDataUrl: body.outputImage,
        durationMs: typeof body.durationMs === 'number' ? body.durationMs : undefined,
        createdAt: now,
        expiresAt,
      });
      selfHostAttemptsBySession.set(sessionKey, used + 1);

      res.json({
        ok: true,
        jobId,
        engine: 'fashn-vton-1.5',
        outputImage: body.outputImage,
        durationMs: body.durationMs ?? null,
        expiresAt,
        previewOnly: true,
        remainingAttempts: Math.max(0, selfHostSettings.maxAttemptsPerCustomer - (used + 1)),
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      const code = isTimeout ? 'TIMEOUT' : 'UNREACHABLE';
      const msg = isTimeout
        ? 'Local GPU engine timed out while generating the preview.'
        : 'Unable to reach the local self-hosted GPU engine.';
      recordSelfHostError(code, msg);
      selfHostJobs.set(jobId, {
        id: jobId,
        sessionKey,
        productId,
        productName,
        colorName,
        category,
        status: 'failed',
        errorCode: code,
        createdAt: now,
        expiresAt: now,
      });
      res.status(503).json({ code, error: msg });
    } finally {
      selfHostInFlight.delete(sessionKey);
    }
  });

  app.delete('/api/selfhost-tryon/jobs/:jobId', (req: Request, res: Response) => {
    const sessionKey = readSessionKey(req);
    const job = selfHostJobs.get(req.params.jobId);
    if (!job || !canAccessSelfHostJob(job.sessionKey, sessionKey)) {
      res.status(404).json({ error: 'Result not found.' });
      return;
    }
    job.outputDataUrl = undefined;
    job.status = 'deleted';
    res.json({ ok: true });
  });

  app.get('/api/admin/selfhost-tryon/status', async (req: Request, res: Response) => {
    const session = verifySession(req);
    if (!session) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    sweepExpiredSelfHostResults();
    const cfg = getSelfHostConfig();
    const forceProbe = req.query.refresh === '1';
    const health = cfg.configured ? await probeSelfHostHealth(forceProbe) : selfHostLastHealth;
    const jobs = Array.from(selfHostJobs.values());
    res.json({
      engine: 'fashn-vton-1.5',
      configured: cfg.configured,
      urlOk: cfg.urlOk,
      tokenValid: cfg.tokenValid,
      urlError: cfg.urlError,
      hostHardware: {
        hasGpu: false,
        ramGb: 4,
        note: 'Web hosting container is CPU-only (4 GB RAM). Run /selfhost-vton-engine on a local GPU machine.',
      },
      health,
      settings: selfHostSettings,
      stats: {
        totalAttempts: jobs.length,
        completedCount: jobs.filter((j) => j.status === 'completed' || j.status === 'deleted').length,
        failedCount: jobs.filter((j) => j.status === 'failed').length,
        todayCompleted: getSelfHostDailyCount(),
      },
      // Sanitized errors only — zero customer images, base64 strings, or personal details.
      recentErrors: selfHostErrorLog.slice(0, 15),
    });
  });

  app.post('/api/admin/selfhost-tryon/settings', (req: Request, res: Response) => {
    const session = verifySession(req);
    if (!session) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    const b = req.body || {};
    if (typeof b.enabled === 'boolean') selfHostSettings.enabled = b.enabled;
    if (typeof b.maxImageSizeMb === 'number' && Number.isFinite(b.maxImageSizeMb)) {
      selfHostSettings.maxImageSizeMb = Math.min(10, Math.max(1, Math.round(b.maxImageSizeMb)));
    }
    if (typeof b.maxAttemptsPerCustomer === 'number' && Number.isFinite(b.maxAttemptsPerCustomer)) {
      selfHostSettings.maxAttemptsPerCustomer = Math.min(50, Math.max(1, Math.round(b.maxAttemptsPerCustomer)));
    }
    if (typeof b.dailyGlobalLimit === 'number' && Number.isFinite(b.dailyGlobalLimit)) {
      selfHostSettings.dailyGlobalLimit = Math.min(2000, Math.max(1, Math.round(b.dailyGlobalLimit)));
    }
    if (typeof b.retentionMinutes === 'number' && Number.isFinite(b.retentionMinutes)) {
      selfHostSettings.retentionMinutes = Math.min(180, Math.max(5, Math.round(b.retentionMinutes)));
    }
    if (typeof b.allowSavingResults === 'boolean') selfHostSettings.allowSavingResults = b.allowSavingResults;
    res.json({ ok: true, settings: selfHostSettings });
  });

  // =========================================================================
  // UNIFIED VIRTUAL TRY-ON PROVIDER API (/api/tryon/*)
  // Switch engine solely via VTON_PROVIDER=auto|demo|selfhost|fashn
  // =========================================================================
  function sweepUnifiedJobs(): void {
    const now = Date.now();
    for (const [id, job] of unifiedJobs.entries()) {
      if (job.outputDataUrl && now > job.expiresAt) {
        job.outputDataUrl = undefined;
      }
      if (now - job.createdAt > 24 * 3600_000) {
        unifiedJobs.delete(id);
      }
    }
  }

  function recordUnifiedError(provider: string, code: string, msg: string): void {
    unifiedErrorLog.unshift({
      at: Date.now(),
      provider,
      code: code.slice(0, 40),
      message: sanitizeEngineErrorText(msg),
    });
    if (unifiedErrorLog.length > 25) unifiedErrorLog.length = 25;
  }

  function checkUnifiedRate(ip: string): boolean {
    const now = Date.now();
    const entry = unifiedRateByIp.get(ip);
    if (!entry || now > entry.resetAt) {
      unifiedRateByIp.set(ip, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= 10) return false;
    entry.count += 1;
    return true;
  }

  function getUnifiedDailyCount(): number {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    const start = d.getTime();
    let count = 0;
    for (const j of unifiedJobs.values()) {
      if (j.createdAt >= start && j.status !== 'failed') count += 1;
    }
    return count;
  }

  function getEffectiveProviderMode(): string {
    return unifiedTryOnSettings.providerOverride !== 'auto'
      ? unifiedTryOnSettings.providerOverride
      : (process.env.VTON_PROVIDER || 'auto').trim().toLowerCase();
  }

  function getEffectiveProvider() {
    return selectActiveProvider({
      providerMode: getEffectiveProviderMode(),
      tryOnCloudApiKey: getVtonApiKey(),
      tryOnCloudBaseUrl: getVtonBaseUrl(),
      selfHostUrl: process.env.VTON_SELFHOST_URL,
      selfHostToken: process.env.VTON_SELFHOST_TOKEN,
      fashnApiKey: process.env.FASHN_API_KEY,
      demoMode: getVtonDemoMode(),
    });
  }

  async function resolveUnifiedStatus(force = false) {
    const provider = getEffectiveProvider();
    const meta = getProviderMetadata(provider);
    const vtonDemo = getVtonDemoMode();
    let status: EngineHealthStatus = 'disconnected';
    let configured = false;
    let gpuAvailable = false;
    let latencyP50Ms: number | null = null;
    let latencyP90Ms: number | null = null;
    let successRate: number | null = null;
    let freeRemaining: number | null = null;
    let purchasedRemaining: number | null = null;
    let spendsFrom: string | null = null;

    if (provider === 'tryoncloud') {
      const apiKey = getVtonApiKey();
      const baseOk = validateTryOnCloudBaseUrl(getVtonBaseUrl()).ok;
      configured = Boolean(apiKey) && baseOk;
      if (force || Date.now() - lastTryOnCloudStatus.checkedAt > 30_000) {
        const pub = await probeTryOnCloudPublicStatus(getVtonBaseUrl());
        lastTryOnCloudStatus = { checkedAt: Date.now(), ...pub };
      }
      latencyP50Ms = lastTryOnCloudStatus.p50Ms;
      latencyP90Ms = lastTryOnCloudStatus.p90Ms;
      successRate = lastTryOnCloudStatus.successRate;

      if (configured) {
        const credits = await fetchTryOnCloudCredits(apiKey, getVtonBaseUrl());
        if (credits.ok) {
          freeRemaining = credits.freeRemaining;
          purchasedRemaining = credits.purchasedRemaining;
          spendsFrom = credits.spendsFrom;
          if (vtonDemo && (credits.freeRemaining <= 0 || credits.spendsFrom !== 'free_allowance')) {
            status = 'quota_exceeded';
          } else if (credits.creditsRemaining <= 0) {
            status = 'quota_exceeded';
          } else {
            status = lastTryOnCloudStatus.status;
          }
        } else {
          status = credits.errorCode === 'INVALID_KEY' || credits.errorCode === 'NO_KEY' ? 'disconnected' : lastTryOnCloudStatus.status;
        }
      } else {
        status = 'disconnected';
      }
      gpuAvailable = status === 'connected';
    } else if (provider === 'selfhost-fashn-v15') {
      const shCfg = getSelfHostConfig();
      configured = shCfg.configured;
      if (configured) {
        const h = await probeSelfHostHealth(force);
        status = h.reachable && h.gpuAvailable ? 'connected' : 'disconnected';
        gpuAvailable = h.gpuAvailable;
      }
    } else if (provider === 'fashn-cloud') {
      configured = Boolean(getFashnApiKey());
      status = configured && !vtonDemo ? 'connected' : 'disconnected';
    } else {
      configured = true;
      if (force || Date.now() - lastDemoStatus.checkedAt > 30_000) {
        lastDemoStatus = { checkedAt: Date.now(), status: await probeDemoSpaceHealth() };
      }
      status = lastDemoStatus.status;
      gpuAvailable = status === 'connected';
    }

    return {
      ...meta,
      configured,
      status,
      gpuAvailable,
      latencyP50Ms,
      latencyP90Ms,
      successRate,
      freeRemaining,
      purchasedRemaining,
      spendsFrom,
      vtonDemoMode: vtonDemo,
      vtonFreeLimit: getEnvVtonFreeLimit(),
      enabled: unifiedTryOnSettings.enabled,
      ready: unifiedTryOnSettings.enabled && configured && status === 'connected',
    };
  }

  app.get('/api/tryon/status', async (req: Request, res: Response) => {
    sweepUnifiedJobs();
    const sessionKey = readSessionKey(req);
    const info = await resolveUnifiedStatus(false);
    const used = sessionKey ? unifiedAttemptsBySession.get(sessionKey) || 0 : 0;
    const freeLimit = getEnvVtonFreeLimit();
    const limit = getVtonDemoMode()
      ? Math.min(unifiedTryOnSettings.maxAttemptsPerCustomer, freeLimit)
      : unifiedTryOnSettings.maxAttemptsPerCustomer;
    const dailyLimit = getVtonDemoMode()
      ? Math.min(unifiedTryOnSettings.dailyGlobalLimit, freeLimit)
      : unifiedTryOnSettings.dailyGlobalLimit;
    res.json({
      ...info,
      maxImageSizeMb: unifiedTryOnSettings.maxImageSizeMb,
      allowedFormats: ['image/jpeg', 'image/png', 'image/webp'],
      retentionMinutes: unifiedTryOnSettings.retentionMinutes,
      allowSavingResults: unifiedTryOnSettings.allowSavingResults,
      safeStopOnQuota: unifiedTryOnSettings.safeStopOnQuota,
      usedAttempts: used,
      attemptLimit: limit,
      remainingAttempts: Math.max(0, limit - used),
      dailyUsed: getUnifiedDailyCount(),
      dailyLimit,
    });
  });

  app.post('/api/tryon/run', express.json({ limit: '16mb' }), async (req: Request, res: Response) => {
    sweepUnifiedJobs();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkUnifiedRate(clientIp)) {
      res.status(429).json({ code: 'RATE_LIMITED', error: 'عدد الطلبات مرتفع مؤقتاً. انتظر دقيقة ثم حاول مجدداً.' });
      return;
    }

    const sessionKey = readSessionKey(req);
    if (!sessionKey) {
      res.status(400).json({ error: 'معرّف الجلسة غير صالح.' });
      return;
    }

    if (!unifiedTryOnSettings.enabled) {
      res.status(503).json({ code: 'DISABLED', error: 'غرفة القياس الافتراضية متوقفة مؤقتاً من لوحة الإدارة.' });
      return;
    }

    if (req.body?.consent !== true) {
      res.status(400).json({ code: 'CONSENT_REQUIRED', error: 'يجب الموافقة الصريحة على إشعار الخصوصية ومعالجة الصورة أولاً.' });
      return;
    }

    if (unifiedInFlight.has(sessionKey)) {
      res.status(409).json({ code: 'BUSY', error: 'هناك عملية توليد جارية حالياً لجلستك. يرجى الانتظار.' });
      return;
    }

    const vtonDemo = getVtonDemoMode();
    const freeLimit = getEnvVtonFreeLimit();
    const effectiveCustomerLimit = vtonDemo
      ? Math.min(unifiedTryOnSettings.maxAttemptsPerCustomer, freeLimit)
      : unifiedTryOnSettings.maxAttemptsPerCustomer;
    const effectiveDailyLimit = vtonDemo
      ? Math.min(unifiedTryOnSettings.dailyGlobalLimit, freeLimit)
      : unifiedTryOnSettings.dailyGlobalLimit;

    const used = unifiedAttemptsBySession.get(sessionKey) || 0;
    if (used >= effectiveCustomerLimit) {
      res.status(403).json({
        code: 'QUOTA_EXCEEDED',
        error: `لقد وصلت إلى الحد المسموح (${effectiveCustomerLimit} تجارب مجانية في هذه النسخة).`,
      });
      return;
    }

    if (getUnifiedDailyCount() >= effectiveDailyLimit) {
      if (unifiedTryOnSettings.safeStopOnQuota) {
        unifiedTryOnSettings.enabled = false;
      }
      res.status(429).json({
        code: 'DAILY_LIMIT',
        error: 'تم بلوغ الحد اليومي المجاني لتجارب القياس الافتراضي. تم الإيقاف الآمن دون أي تكلفة.',
      });
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    const personImage = typeof req.body?.personImage === 'string' ? req.body.personImage.trim() : '';
    const garmentImageRaw = typeof req.body?.garmentImage === 'string' ? req.body.garmentImage.trim() : '';
    const productId = typeof req.body?.productId === 'string' ? req.body.productId.slice(0, 80) : '';
    const productName = typeof req.body?.productName === 'string' ? req.body.productName.slice(0, 120) : 'SUVARI Suit';
    const colorName = typeof req.body?.colorName === 'string' ? req.body.colorName.slice(0, 60) : 'Default';
    const sizeLabel = typeof req.body?.sizeLabel === 'string' ? req.body.sizeLabel.slice(0, 30) : '';
    const categoryRaw = typeof req.body?.category === 'string' ? req.body.category : 'tops';
    const category: 'tops' | 'bottoms' | 'one-pieces' =
      categoryRaw === 'bottoms' || categoryRaw === 'one-pieces' ? categoryRaw : 'tops';
    const garmentPhotoType: 'model' | 'flat-lay' = req.body?.garmentPhotoType === 'flat-lay' ? 'flat-lay' : 'model';

    const personCheck = validateBase64ImageWithMagic(personImage, unifiedTryOnSettings.maxImageSizeMb, allowed);
    if (!personCheck.ok) {
      res.status(400).json({ code: 'INVALID_PERSON_IMAGE', error: personCheck.error });
      return;
    }

    const garmentCheck = resolveGarmentImageForFashn(garmentImageRaw, unifiedTryOnSettings.maxImageSizeMb, allowed);
    if (!garmentCheck.ok || !garmentCheck.value) {
      res.status(400).json({ code: 'INVALID_GARMENT_IMAGE', error: garmentCheck.error || 'صورة البدلة غير صالحة.' });
      return;
    }

    const provider = getEffectiveProvider();
    const jobId = `tr-${crypto.randomBytes(12).toString('hex')}`;
    const now = Date.now();
    unifiedInFlight.add(sessionKey);

    try {
      const desc = `luxury tailored mens suit jacket ${colorName} ${productName}`.trim();
      let result;
      if (provider === 'tryoncloud') {
        const apiKey = getVtonApiKey();
        if (!apiKey) {
          res.status(503).json({
            code: 'TRYONCLOUD_KEY_MISSING',
            provider,
            error: 'لم يتم إضافة مفتاح TryOnCloud المجاني (VTON_API_KEY) على السيرفر بعد.',
          });
          return;
        }
        result = await runTryOnCloudVton(
          {
            personImageDataUrl: personImage,
            garmentImageDataUrl: garmentCheck.value,
            garmentDescription: desc,
            category,
            garmentPhotoType,
            idempotencyKey: jobId,
            customerId: sessionKey.slice(0, 48),
          },
          {
            apiKey,
            baseUrl: getVtonBaseUrl(),
            requireFreeOnly: vtonDemo,
          }
        );
      } else if (provider === 'selfhost-fashn-v15') {
        const shCfg = getSelfHostConfig();
        if (!shCfg.configured) {
          res.status(503).json({ code: 'SELFHOST_NOT_CONFIGURED', error: 'سيرفر المحل المحلي غير مربوط حالياً.' });
          return;
        }
        result = await runSelfHostedVton(
          { personImageDataUrl: personImage, garmentImageDataUrl: garmentCheck.value, garmentDescription: desc, category, garmentPhotoType },
          shCfg.baseUrl,
          shCfg.token
        );
      } else if (provider === 'fashn-cloud') {
        const fKey = getFashnApiKey();
        if (!fKey || vtonDemo) {
          res.status(503).json({ code: 'FASHN_NOT_CONFIGURED', error: 'مفتاح FASHN AI غير مفعّل أو وضع التجربة المجانية فقط نشط.' });
          return;
        }
        result = await runFashnCloudVton(
          { personImageDataUrl: personImage, garmentImageDataUrl: garmentCheck.value, garmentDescription: desc, category, garmentPhotoType },
          fKey
        );
      } else {
        result = await runDemoIdmVton({
          personImageDataUrl: personImage,
          garmentImageDataUrl: garmentCheck.value,
          garmentDescription: desc,
          category,
          garmentPhotoType,
        });
      }

      if (!result.ok || !result.outputImage) {
        if (result.quotaExceeded && provider === 'demo-idm-vton') {
          lastDemoStatus = { checkedAt: Date.now(), status: 'quota_exceeded' };
        }
        if (result.quotaExceeded && provider === 'tryoncloud' && unifiedTryOnSettings.safeStopOnQuota) {
          unifiedTryOnSettings.enabled = false;
        }
        recordUnifiedError(provider, result.errorCode || 'FAILED', result.error || 'Generation failed');
        unifiedJobs.set(jobId, {
          id: jobId,
          sessionKey,
          provider,
          productId,
          productName,
          colorName,
          sizeLabel,
          status: 'failed',
          errorCode: result.errorCode || 'FAILED',
          durationMs: result.durationMs,
          createdAt: now,
          expiresAt: now,
        });
        // Never deduct customer attempt on failed generation
        res.status(result.quotaExceeded ? 429 : 502).json({
          code: result.errorCode || 'FAILED',
          provider,
          retryAfterSec: result.retryAfterSec,
          error: result.error || 'تعذر توليد صورة القياس الافتراضي حالياً.',
        });
        return;
      }

      const expiresAt = now + unifiedTryOnSettings.retentionMinutes * 60_000;
      unifiedJobs.set(jobId, {
        id: jobId,
        sessionKey,
        provider,
        productId,
        productName,
        colorName,
        sizeLabel,
        status: 'completed',
        outputDataUrl: result.outputImage,
        externalResultId: result.externalResultId,
        creditWasFree: result.creditWasFree,
        durationMs: result.durationMs,
        createdAt: now,
        expiresAt,
      });
      unifiedAttemptsBySession.set(sessionKey, used + 1);

      res.json({
        ok: true,
        jobId,
        provider,
        outputImage: result.outputImage,
        creditWasFree: result.creditWasFree,
        durationMs: result.durationMs,
        expiresAt,
        previewOnly: true,
        remainingAttempts: Math.max(0, effectiveCustomerLimit - (used + 1)),
      });
    } finally {
      unifiedInFlight.delete(sessionKey);
    }
  });

  app.get('/api/tryon/jobs/:jobId', (req: Request, res: Response) => {
    sweepUnifiedJobs();
    const sessionKey = readSessionKey(req);
    const job = unifiedJobs.get(req.params.jobId);
    if (!job || !canAccessSelfHostJob(job.sessionKey, sessionKey)) {
      res.status(404).json({ error: 'النتيجة غير موجودة أو انتهت صلاحيتها.' });
      return;
    }
    res.json({
      jobId: job.id,
      provider: job.provider,
      status: job.status,
      outputImage: job.outputDataUrl || null,
      durationMs: job.durationMs ?? null,
      expiresAt: job.expiresAt,
      previewOnly: true,
    });
  });

  app.delete('/api/tryon/jobs/:jobId', async (req: Request, res: Response) => {
    const sessionKey = readSessionKey(req);
    const job = unifiedJobs.get(req.params.jobId);
    if (!job || !canAccessSelfHostJob(job.sessionKey, sessionKey)) {
      res.status(404).json({ error: 'النتيجة غير موجودة.' });
      return;
    }
    const extId = job.externalResultId;
    const provider = job.provider;
    job.outputDataUrl = undefined;
    job.externalResultId = undefined;
    job.status = 'deleted';
    let upstreamDeleted = false;
    if (provider === 'tryoncloud' && extId && getVtonApiKey()) {
      upstreamDeleted = await deleteTryOnCloudResult(extId, getVtonApiKey(), getVtonBaseUrl());
    }
    res.json({ ok: true, upstreamDeleted });
  });

  app.get('/api/admin/tryon/status', async (req: Request, res: Response) => {
    const session = verifySession(req);
    if (!session) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    sweepUnifiedJobs();
    const active = await resolveUnifiedStatus(req.query.refresh === '1');
    const demoHealth = active.provider === 'demo-idm-vton' ? active.status : await probeDemoSpaceHealth();
    const shCfg = getSelfHostConfig();
    const shHealth = shCfg.configured ? await probeSelfHostHealth(false) : selfHostLastHealth;
    const jobs = Array.from(unifiedJobs.values());
    res.json({
      active,
      providerModeEnv: (process.env.VTON_PROVIDER || 'auto').trim().toLowerCase(),
      providerOverride: unifiedTryOnSettings.providerOverride,
      providersConfigured: {
        tryoncloud: Boolean(getVtonApiKey()) && validateTryOnCloudBaseUrl(getVtonBaseUrl()).ok,
        demo: true,
        selfhost: shCfg.configured,
        fashn: Boolean(getFashnApiKey()) && !getVtonDemoMode(),
      },
      demoProviderStatus: demoHealth,
      selfHostReady: shCfg.configured && shHealth.reachable && shHealth.gpuAvailable,
      selfHostConfigured: shCfg.configured,
      settings: unifiedTryOnSettings,
      vtonDemoMode: getVtonDemoMode(),
      vtonFreeLimit: getEnvVtonFreeLimit(),
      stats: {
        totalAttempts: jobs.length,
        completedCount: jobs.filter((j) => j.status === 'completed' || j.status === 'deleted').length,
        failedCount: jobs.filter((j) => j.status === 'failed').length,
        todayUsed: getUnifiedDailyCount(),
      },
      // Strictly sanitized errors — zero keys, zero customer photos, zero PII.
      recentErrors: unifiedErrorLog.slice(0, 15),
    });
  });

  app.post('/api/admin/tryon/settings', (req: Request, res: Response) => {
    const session = verifySession(req);
    if (!session) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    const b = req.body || {};
    const vtonDemo = getVtonDemoMode();
    const freeCap = getEnvVtonFreeLimit();
    if (typeof b.enabled === 'boolean') unifiedTryOnSettings.enabled = b.enabled;
    if (typeof b.safeStopOnQuota === 'boolean') unifiedTryOnSettings.safeStopOnQuota = b.safeStopOnQuota;
    if (['auto', 'tryoncloud', 'demo', 'selfhost', 'fashn'].includes(String(b.providerOverride))) {
      unifiedTryOnSettings.providerOverride = String(b.providerOverride) as TryOnProviderMode;
    }
    if (typeof b.maxAttemptsPerCustomer === 'number' && Number.isFinite(b.maxAttemptsPerCustomer)) {
      const cap = vtonDemo ? freeCap : 50;
      unifiedTryOnSettings.maxAttemptsPerCustomer = Math.min(cap, Math.max(1, Math.round(b.maxAttemptsPerCustomer)));
    }
    if (typeof b.dailyGlobalLimit === 'number' && Number.isFinite(b.dailyGlobalLimit)) {
      const cap = vtonDemo ? freeCap : 2000;
      unifiedTryOnSettings.dailyGlobalLimit = Math.min(cap, Math.max(1, Math.round(b.dailyGlobalLimit)));
    }
    if (typeof b.maxImageSizeMb === 'number' && Number.isFinite(b.maxImageSizeMb)) {
      unifiedTryOnSettings.maxImageSizeMb = Math.min(10, Math.max(1, Math.round(b.maxImageSizeMb)));
    }
    if (typeof b.retentionMinutes === 'number' && Number.isFinite(b.retentionMinutes)) {
      unifiedTryOnSettings.retentionMinutes = Math.min(180, Math.max(5, Math.round(b.retentionMinutes)));
    }
    if (typeof b.allowSavingResults === 'boolean') unifiedTryOnSettings.allowSavingResults = b.allowSavingResults;
    res.json({ ok: true, settings: unifiedTryOnSettings });
  });

  // Optional WhatsApp / SMS coupon delivery (never fakes delivery when providers are unconfigured)
  app.post('/api/admin/notifications/send-coupon', async (req: Request, res: Response) => {
    const session = verifySession(req);
    if (!session) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }

    const channel = req.body?.channel === 'whatsapp' ? 'whatsapp' : req.body?.channel === 'sms' ? 'sms' : null;
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/[^\d+]/g, '').slice(0, 20) : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 600) : '';
    if (!channel || phone.length < 8 || message.length < 5) {
      res.status(400).json({ error: 'Valid channel (whatsapp/sms), phone, and message are required.' });
      return;
    }

    if (channel === 'sms' && demoMode) {
      res.json({
        configured: false,
        delivered: false,
        disabled: true,
        channel: 'sms',
        reason: 'SMS is temporarily disabled in DEMO mode. Orders and coupons continue to work normally, and WhatsApp uses wa.me links.',
      });
      return;
    }

    const urlEnv = channel === 'whatsapp' ? (process.env.WHATSAPP_API_URL || '').trim() : (process.env.SMS_API_URL || '').trim();
    const tokenEnv = channel === 'whatsapp' ? (process.env.WHATSAPP_API_TOKEN || '').trim() : (process.env.SMS_API_TOKEN || '').trim();

    if (!urlEnv || !tokenEnv) {
      res.json({
        configured: false,
        delivered: false,
        channel,
        reason:
          channel === 'whatsapp'
            ? 'WhatsApp API is not configured. Use the direct wa.me link instead — no API needed.'
            : 'SMS provider is not configured and is temporarily disabled without affecting orders.',
      });
      return;
    }

    if (!isSafeExternalHttpsUrl(urlEnv)) {
      res.status(500).json({ configured: false, delivered: false, reason: 'Provider URL must be a valid external HTTPS endpoint.' });
      return;
    }

    try {
      const upstream = await fetch(urlEnv, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenEnv}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ to: phone, message }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!upstream.ok) {
        res.status(502).json({
          configured: true,
          delivered: false,
          channel,
          reason: `Provider rejected message with status ${upstream.status}.`,
        });
        return;
      }
      res.json({ configured: true, delivered: true, channel });
    } catch {
      res.status(502).json({
        configured: true,
        delivered: false,
        channel,
        reason: 'Unable to reach notification provider.',
      });
    }
  });

  // =========================================================================
  // ISOLATED DYNAMIC DEMO CMS & E-COMMERCE BACKEND (.demo-data JSON store)
  // Strictly separated from Firebase/Firestore and production data.
  // =========================================================================
  const cmsJson = express.json({ limit: '12mb' });

  const requireDemoAdmin = (req: Request, res: Response): SessionRecord | null => {
    const sess = verifySession(req);
    if (!sess) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return null;
    }
    return sess;
  };

  // Public storefront read (sanitized: zero hashes, salts, or other customers' PII)
  app.get('/api/demo-cms/public', (_req: Request, res: Response) => {
    const store = loadDemoCmsStore(__dirname);
    res.json(toPublicDemoPayload(store));
  });

  // Demo customer accounts (scrypt hashed, in-memory Bearer token)
  app.post('/api/demo-cms/customer/register', (req: Request, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (name.length < 2) { res.status(400).json({ error: 'يرجى إدخال الاسم الكامل.' }); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { res.status(400).json({ error: 'البريد الإلكتروني غير صالح.' }); return; }
    if (phone.replace(/\D/g, '').length < 8) { res.status(400).json({ error: 'رقم الهاتف غير صالح.' }); return; }
    if (password.length < 6 || password.length > 128) { res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.' }); return; }

    const store = loadDemoCmsStore(__dirname);
    if (store.customers.some((c) => c.email && c.email.toLowerCase() === email && c.hasAccount)) {
      res.status(409).json({ error: 'هذا البريد مسجل بالفعل كحساب عميل تجريبي.' });
      return;
    }
    const { salt, hashHex } = hashPassword(password);
    const now = Date.now();
    const customerId = `dcust-${now}-${crypto.randomBytes(3).toString('hex')}`;
    const existing = store.customers.find((c) => c.phone.replace(/\D/g, '') === phone.replace(/\D/g, ''));
    if (existing) {
      existing.name = name.slice(0, 120);
      existing.email = email;
      existing.hasAccount = true;
      existing.active = true;
      existing.passwordSalt = salt;
      existing.passwordHashHex = hashHex;
      existing.updatedAt = now;
      saveDemoCmsStore(__dirname, pushDemoAudit(store, `customer:${email}`, 'customer.registered', 'customer', existing.id, `Demo customer account created: ${email}`));
      const token = issueCustomerSession(existing.id, email);
      res.status(201).json({
        token,
        customer: { id: existing.id, name: existing.name, email, phone: existing.phone, orderCount: existing.orderCount, totalSpentEgp: existing.totalSpentEgp },
      });
      return;
    }
    const newCust = {
      id: customerId,
      name: name.slice(0, 120),
      email,
      phone: phone.slice(0, 28),
      hasAccount: true,
      active: true,
      orderCount: 0,
      totalSpentEgp: 0,
      passwordSalt: salt,
      passwordHashHex: hashHex,
      createdAt: now,
      updatedAt: now,
    };
    saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, customers: [newCust, ...store.customers] }, `customer:${email}`, 'customer.registered', 'customer', customerId, `Demo customer registered: ${name}`)
    );
    const token = issueCustomerSession(customerId, email);
    res.status(201).json({
      token,
      customer: { id: customerId, name: newCust.name, email, phone: newCust.phone, orderCount: 0, totalSpentEgp: 0 },
    });
  });

  app.post('/api/demo-cms/customer/login', (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) { res.status(429).json({ error: 'محاولات كثيرة. انتظر قليلاً.' }); return; }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) { res.status(400).json({ error: 'أدخل البريد الإلكتروني وكلمة المرور.' }); return; }
    const store = loadDemoCmsStore(__dirname);
    const cust = store.customers.find((c) => c.hasAccount && c.email && c.email.toLowerCase() === email);
    if (!cust || !cust.active || !cust.passwordSalt || !cust.passwordHashHex) {
      res.status(401).json({ error: 'بيانات الدخول غير صحيحة.' });
      return;
    }
    if (!verifyPasswordHash(password, cust.passwordSalt, cust.passwordHashHex)) {
      res.status(401).json({ error: 'بيانات الدخول غير صحيحة.' });
      return;
    }
    loginAttempts.delete(clientIp);
    const token = issueCustomerSession(cust.id, email);
    res.json({
      token,
      customer: {
        id: cust.id,
        name: cust.name,
        email: cust.email,
        phone: cust.phone,
        address: cust.address,
        governorateCode: cust.governorateCode,
        orderCount: cust.orderCount,
        totalSpentEgp: cust.totalSpentEgp,
      },
    });
  });

  app.get('/api/demo-cms/customer/me', (req: Request, res: Response) => {
    const sess = verifyCustomerSession(req);
    if (!sess) { res.status(401).json({ error: 'Unauthorized' }); return; }
    const store = loadDemoCmsStore(__dirname);
    const cust = store.customers.find((c) => c.id === sess.customerId);
    if (!cust || !cust.active) { res.status(401).json({ error: 'Account unavailable' }); return; }
    const myOrders = store.orders.filter(
      (o) => o.customerId === cust.id || (cust.phone && o.customerPhone.replace(/\D/g, '') === cust.phone.replace(/\D/g, ''))
    );
    res.json({
      customer: {
        id: cust.id,
        name: cust.name,
        email: cust.email,
        phone: cust.phone,
        address: cust.address,
        governorateCode: cust.governorateCode,
        orderCount: cust.orderCount,
        totalSpentEgp: cust.totalSpentEgp,
      },
      orders: myOrders,
    });
  });

  app.post('/api/demo-cms/customer/logout', (req: Request, res: Response) => {
    const tok = readBearerToken(req);
    if (tok) demoCustomerSessions.delete(tok);
    res.json({ ok: true });
  });

  // Authoritative Demo Checkout (no real payments, no external shipping dispatch)
  app.post('/api/demo-cms/orders', (req: Request, res: Response) => {
    const custSess = verifyCustomerSession(req);
    const store = loadDemoCmsStore(__dirname);
    if (!store.paymentConfig.codDemoEnabled) {
      res.status(503).json({ error: 'الطلبات التجريبية متوقفة مؤقتاً من لوحة الإدارة.' });
      return;
    }
    const items = Array.isArray(req.body?.items)
      ? req.body.items.map((it: Record<string, unknown>) => ({
          productId: String(it?.productId || ''),
          variantId: String(it?.variantId || ''),
          quantity: Number(it?.quantity || 0),
        }))
      : [];
    const result = computeAuthoritativeDemoOrder(store, {
      customerId: custSess?.customerId,
      customerName: String(req.body?.customerName || ''),
      customerPhone: String(req.body?.customerPhone || ''),
      customerEmail: req.body?.customerEmail ? String(req.body.customerEmail) : undefined,
      governorateCode: String(req.body?.governorateCode || ''),
      address: String(req.body?.address || ''),
      notes: req.body?.notes ? String(req.body.notes) : undefined,
      couponCode: req.body?.couponCode ? String(req.body.couponCode) : undefined,
      items,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const order = result.order;
    const now = Date.now();
    // Upsert demo customer directory entry
    const cleanPhone = order.customerPhone.replace(/\D/g, '');
    const custIdx = store.customers.findIndex((c) => c.phone.replace(/\D/g, '') === cleanPhone || (custSess && c.id === custSess.customerId));
    const nextCustomers = [...store.customers];
    if (custIdx >= 0) {
      const c = nextCustomers[custIdx];
      nextCustomers[custIdx] = {
        ...c,
        name: order.customerName,
        email: order.customerEmail || c.email,
        governorateCode: order.governorateCode,
        address: order.address,
        orderCount: c.orderCount + 1,
        totalSpentEgp: c.totalSpentEgp + order.totalEgp,
        lastOrderNumber: order.orderNumber,
        updatedAt: now,
      };
      order.customerId = c.id;
    } else {
      const newId = `dcust-${now}-${crypto.randomBytes(3).toString('hex')}`;
      order.customerId = newId;
      nextCustomers.unshift({
        id: newId,
        name: order.customerName,
        email: order.customerEmail,
        phone: order.customerPhone,
        governorateCode: order.governorateCode,
        address: order.address,
        hasAccount: false,
        active: true,
        orderCount: 1,
        totalSpentEgp: order.totalEgp,
        lastOrderNumber: order.orderNumber,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Reserve demo stock in default warehouse
    const defaultWh = store.warehouses.find((w) => w.isDefault) || store.warehouses[0];
    const nextInv = { ...store.inventory };
    if (defaultWh) {
      for (const it of order.items) {
        const key = `${defaultWh.id}__${it.productId}__${it.variantId}`;
        const cell = nextInv[key] || { physical: 5, reserved: 0 };
        nextInv[key] = { physical: cell.physical, reserved: cell.reserved + it.quantity };
      }
    }

    const nextPromos = result.appliedPromo
      ? store.promotions.map((p) => (p.id === result.appliedPromo!.id ? { ...p, usageCount: (p.usageCount || 0) + 1 } : p))
      : store.promotions;

    saveDemoCmsStore(
      __dirname,
      pushDemoAudit(
        {
          ...store,
          orders: [order, ...store.orders],
          customers: nextCustomers,
          inventory: nextInv,
          promotions: nextPromos,
        },
        'customer:demo-checkout',
        'order.created',
        'order',
        order.orderNumber,
        `Demo order ${order.orderNumber} (${order.totalEgp} EGP, COD Demo)`
      )
    );

    res.status(201).json({
      ok: true,
      isDemo: true,
      orderNumber: order.orderNumber,
      phoneLast4: order.phoneLast4,
      totalEgp: order.totalEgp,
      status: order.status,
    });
  });

  // Public sanitized demo order tracking (no PII exposed)
  app.post('/api/demo-cms/track', (req: Request, res: Response) => {
    const num = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim().toUpperCase() : '';
    const last4 = typeof req.body?.phoneLast4 === 'string' ? req.body.phoneLast4.replace(/\D/g, '').slice(-4) : '';
    if (!num || last4.length !== 4) {
      res.status(400).json({ error: 'رقم الطلب وآخر 4 أرقام من الهاتف مطلوبان.' });
      return;
    }
    const store = loadDemoCmsStore(__dirname);
    const match = store.orders.find((o) => o.orderNumber.toUpperCase() === num && o.phoneLast4 === last4);
    if (!match) {
      res.status(404).json({ error: 'لم يتم العثور على طلب مطابق.' });
      return;
    }
    const zone = store.shippingZones.find((z) => z.code === match.governorateCode);
    res.json({
      isDemo: true,
      orderNumber: match.orderNumber,
      governorateNameAr: match.governorateNameAr,
      governorateNameEn: match.governorateNameEn,
      etaAr: zone?.etaAr,
      etaEn: zone?.etaEn,
      status: match.status,
      itemCount: match.items.reduce((s, i) => s + i.quantity, 0),
      statusHistory: match.statusHistory.map(({ status, noteAr, noteEn, at }) => ({ status, noteAr, noteEn, at })),
      createdAt: match.createdAt,
      updatedAt: match.updatedAt,
    });
  });

  // --- Protected Admin Routes ---
  app.get('/api/demo-cms/admin/state', (req: Request, res: Response) => {
    if (!requireDemoAdmin(req, res)) return;
    const store = loadDemoCmsStore(__dirname);
    res.json(toAdminDemoPayload(store));
  });

  app.put('/api/demo-cms/admin/settings', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const incomingSettings = req.body?.settings;
    const incomingTheme = req.body?.theme;
    const incomingPayment = req.body?.paymentConfig;

    const nextSettings = { ...store.settings };
    if (incomingSettings && typeof incomingSettings === 'object') {
      if (typeof incomingSettings.brandName === 'string' && incomingSettings.brandName.trim()) {
        nextSettings.brandName = incomingSettings.brandName.trim().slice(0, 80);
      }
      if (typeof incomingSettings.taglineAr === 'string') nextSettings.taglineAr = incomingSettings.taglineAr.slice(0, 300);
      if (typeof incomingSettings.taglineEn === 'string') nextSettings.taglineEn = incomingSettings.taglineEn.slice(0, 300);
      if (typeof incomingSettings.heroHeadlineAr === 'string') nextSettings.heroHeadlineAr = incomingSettings.heroHeadlineAr.slice(0, 160);
      if (typeof incomingSettings.heroHeadlineEn === 'string') nextSettings.heroHeadlineEn = incomingSettings.heroHeadlineEn.slice(0, 160);
      if (incomingSettings.logoUrl !== undefined) {
        if (!isSafeCmsMediaUrl(incomingSettings.logoUrl)) { res.status(400).json({ error: 'رابط الشعار غير صالح أو غير آمن.' }); return; }
        nextSettings.logoUrl = incomingSettings.logoUrl;
      }
      if (incomingSettings.heroImageUrl !== undefined) {
        if (!isSafeCmsMediaUrl(incomingSettings.heroImageUrl)) { res.status(400).json({ error: 'رابط صورة الـ Hero غير صالح.' }); return; }
        nextSettings.heroImageUrl = incomingSettings.heroImageUrl;
      }
      if (typeof incomingSettings.contactEmail === 'string') nextSettings.contactEmail = incomingSettings.contactEmail.slice(0, 160);
      if (typeof incomingSettings.contactPhone === 'string') nextSettings.contactPhone = incomingSettings.contactPhone.slice(0, 40);
      if (typeof incomingSettings.whatsappNumber === 'string') nextSettings.whatsappNumber = incomingSettings.whatsappNumber.replace(/[^\d+]/g, '').slice(0, 24);
      if (typeof incomingSettings.addressAr === 'string') nextSettings.addressAr = incomingSettings.addressAr.slice(0, 240);
      if (typeof incomingSettings.addressEn === 'string') nextSettings.addressEn = incomingSettings.addressEn.slice(0, 240);
      if (incomingSettings.instagramUrl !== undefined && isSafeExternalLinkUrl(incomingSettings.instagramUrl)) nextSettings.instagramUrl = incomingSettings.instagramUrl;
      if (incomingSettings.facebookUrl !== undefined && isSafeExternalLinkUrl(incomingSettings.facebookUrl)) nextSettings.facebookUrl = incomingSettings.facebookUrl;
      if (incomingSettings.tiktokUrl !== undefined && isSafeExternalLinkUrl(incomingSettings.tiktokUrl)) nextSettings.tiktokUrl = incomingSettings.tiktokUrl;
      if (incomingSettings.whatsappUrl !== undefined && isSafeExternalLinkUrl(incomingSettings.whatsappUrl)) nextSettings.whatsappUrl = incomingSettings.whatsappUrl;
      if (incomingSettings.defaultLanguage === 'ar' || incomingSettings.defaultLanguage === 'en') nextSettings.defaultLanguage = incomingSettings.defaultLanguage;
      if (incomingSettings.freeShippingThresholdEgp !== undefined) nextSettings.freeShippingThresholdEgp = clampInt(incomingSettings.freeShippingThresholdEgp, 0, 100000, 5000);
      if (typeof incomingSettings.announcementActive === 'boolean') nextSettings.announcementActive = incomingSettings.announcementActive;
      if (typeof incomingSettings.announcementAr === 'string') nextSettings.announcementAr = incomingSettings.announcementAr.slice(0, 260);
      if (typeof incomingSettings.announcementEn === 'string') nextSettings.announcementEn = incomingSettings.announcementEn.slice(0, 260);
      if (typeof incomingSettings.showIntro === 'boolean') nextSettings.showIntro = incomingSettings.showIntro;
      if (typeof incomingSettings.demoBannerVisible === 'boolean') nextSettings.demoBannerVisible = incomingSettings.demoBannerVisible;
      if (typeof incomingSettings.copyrightAr === 'string') nextSettings.copyrightAr = incomingSettings.copyrightAr.slice(0, 160);
      if (typeof incomingSettings.copyrightEn === 'string') nextSettings.copyrightEn = incomingSettings.copyrightEn.slice(0, 160);
      if (typeof incomingSettings.welcomeMessageAr === 'string') nextSettings.welcomeMessageAr = incomingSettings.welcomeMessageAr.slice(0, 240);
      if (typeof incomingSettings.welcomeMessageEn === 'string') nextSettings.welcomeMessageEn = incomingSettings.welcomeMessageEn.slice(0, 240);
    }

    const nextTheme = { ...store.theme };
    if (incomingTheme && typeof incomingTheme === 'object') {
      nextTheme.primaryGold = sanitizeHexColor(incomingTheme.primaryGold, store.theme.primaryGold);
      nextTheme.primaryGoldHover = sanitizeHexColor(incomingTheme.primaryGoldHover, store.theme.primaryGoldHover);
      nextTheme.bgPrimary = sanitizeHexColor(incomingTheme.bgPrimary, store.theme.bgPrimary);
      nextTheme.bgSurface = sanitizeHexColor(incomingTheme.bgSurface, store.theme.bgSurface);
      nextTheme.textPrimary = sanitizeHexColor(incomingTheme.textPrimary, store.theme.textPrimary);
      nextTheme.textMuted = sanitizeHexColor(incomingTheme.textMuted, store.theme.textMuted);
      if (typeof incomingTheme.fontDisplayAr === 'string') nextTheme.fontDisplayAr = incomingTheme.fontDisplayAr.slice(0, 60);
      if (typeof incomingTheme.fontDisplayEn === 'string') nextTheme.fontDisplayEn = incomingTheme.fontDisplayEn.slice(0, 60);
      if (typeof incomingTheme.fontBodyAr === 'string') nextTheme.fontBodyAr = incomingTheme.fontBodyAr.slice(0, 60);
      if (typeof incomingTheme.fontBodyEn === 'string') nextTheme.fontBodyEn = incomingTheme.fontBodyEn.slice(0, 60);
      if (incomingTheme.borderRadiusPx !== undefined) nextTheme.borderRadiusPx = clampInt(incomingTheme.borderRadiusPx, 0, 24, 0);
      if (typeof incomingTheme.desktopHeaderTall === 'boolean') nextTheme.desktopHeaderTall = incomingTheme.desktopHeaderTall;
      if (typeof incomingTheme.mobileCompactHeader === 'boolean') nextTheme.mobileCompactHeader = incomingTheme.mobileCompactHeader;
    }

    const nextPayment = { ...store.paymentConfig };
    if (incomingPayment && typeof incomingPayment === 'object') {
      if (typeof incomingPayment.codDemoEnabled === 'boolean') nextPayment.codDemoEnabled = incomingPayment.codDemoEnabled;
      if (typeof incomingPayment.allowCoupons === 'boolean') nextPayment.allowCoupons = incomingPayment.allowCoupons;
      if (typeof incomingPayment.codTitleAr === 'string') nextPayment.codTitleAr = incomingPayment.codTitleAr.slice(0, 120);
      if (typeof incomingPayment.codTitleEn === 'string') nextPayment.codTitleEn = incomingPayment.codTitleEn.slice(0, 120);
      if (typeof incomingPayment.codDescAr === 'string') nextPayment.codDescAr = incomingPayment.codDescAr.slice(0, 260);
      if (typeof incomingPayment.codDescEn === 'string') nextPayment.codDescEn = incomingPayment.codDescEn.slice(0, 260);
      if (typeof incomingPayment.demoNoticeAr === 'string') nextPayment.demoNoticeAr = incomingPayment.demoNoticeAr.slice(0, 260);
      if (typeof incomingPayment.demoNoticeEn === 'string') nextPayment.demoNoticeEn = incomingPayment.demoNoticeEn.slice(0, 260);
      nextPayment.onlinePaymentEnabled = false;
    }

    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, settings: nextSettings, theme: nextTheme, paymentConfig: nextPayment }, sess.username, 'settings.updated', 'settings', 'global', 'Updated store settings / theme / payment config.')
    );
    res.json(toAdminDemoPayload(updated));
  });

  app.put('/api/demo-cms/admin/homepage', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const hp = req.body?.homepage;
    if (!hp || typeof hp !== 'object') {
      res.status(400).json({ error: 'بيانات الصفحة الرئيسية مطلوبة.' });
      return;
    }
    const nextBanners: DemoBanner[] = Array.isArray(hp.banners)
      ? hp.banners
          .filter((b: DemoBanner) => b && typeof b === 'object' && isSafeCmsMediaUrl(b.imageUrl || ''))
          .map((b: DemoBanner, idx: number) => ({
            id: String(b.id || `banner-${Date.now()}-${idx}`).slice(0, 60),
            titleAr: String(b.titleAr || '').slice(0, 160),
            titleEn: String(b.titleEn || '').slice(0, 160),
            subtitleAr: String(b.subtitleAr || '').slice(0, 320),
            subtitleEn: String(b.subtitleEn || '').slice(0, 320),
            ctaLabelAr: String(b.ctaLabelAr || 'تصفّح').slice(0, 60),
            ctaLabelEn: String(b.ctaLabelEn || 'Explore').slice(0, 60),
            ctaTarget: ['collections', 'fitting', 'track', 'about', 'contact', 'offers'].includes(b.ctaTarget) ? b.ctaTarget : 'collections',
            imageUrl: b.imageUrl || '',
            active: Boolean(b.active),
            device: ['all', 'desktop', 'mobile'].includes(b.device) ? b.device : 'all',
            sortOrder: clampInt(b.sortOrder, 1, 999, idx + 1),
          }))
      : store.homepage.banners;

    const nextFooterLinks: DemoFooterLink[] = Array.isArray(hp.footerLinks)
      ? hp.footerLinks.map((fl: DemoFooterLink, idx: number) => ({
          id: String(fl.id || `fl-${idx}`).slice(0, 60),
          group: fl.group === 'policies' ? 'policies' : 'explore',
          labelAr: String(fl.labelAr || '').slice(0, 80),
          labelEn: String(fl.labelEn || '').slice(0, 80),
          target: ['collections', 'home', 'track', 'about', 'contact', 'terms', 'privacy', 'returns', 'fitting'].includes(fl.target) ? fl.target : 'collections',
          enabled: Boolean(fl.enabled),
        }))
      : store.homepage.footerLinks;

    const nextHomepage = {
      ...store.homepage,
      ...hp,
      sections: Array.isArray(hp.sections)
        ? hp.sections.map((s: { id: string; enabled: boolean; sortOrder: number; labelAr: string; labelEn: string }, idx: number) => ({
            ...s,
            enabled: Boolean(s.enabled),
            sortOrder: clampInt(s.sortOrder, 1, 99, idx + 1),
          }))
        : store.homepage.sections,
      banners: nextBanners,
      footerLinks: nextFooterLinks,
      heroCopy: hp.heroCopy && typeof hp.heroCopy === 'object' ? hp.heroCopy : store.homepage.heroCopy,
      storyChapters: Array.isArray(hp.storyChapters) ? hp.storyChapters.slice(0, 6) : store.homepage.storyChapters,
    };

    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, homepage: nextHomepage }, sess.username, 'homepage.updated', 'homepage', 'home', 'Updated homepage layout, sections, hero copy, banners, or footer.')
    );
    res.json(toAdminDemoPayload(updated));
  });

  // Categories CRUD
  app.post('/api/demo-cms/admin/categories', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const nameAr = String(req.body?.nameAr || '').trim();
    const nameEn = String(req.body?.nameEn || '').trim() || nameAr;
    if (!nameAr && !nameEn) { res.status(400).json({ error: 'اسم القسم مطلوب.' }); return; }
    const slug = slugifyDemoText(String(req.body?.slug || nameEn || nameAr));
    if (store.categories.some((c) => c.slug === slug)) { res.status(409).json({ error: 'هذا القسم موجود بالفعل.' }); return; }
    const imageUrl = req.body?.imageUrl || '';
    if (!isSafeCmsMediaUrl(imageUrl)) { res.status(400).json({ error: 'رابط صورة القسم غير صالح.' }); return; }
    const now = Date.now();
    const cat: Category = {
      id: `cat-${slug}-${now.toString().slice(-4)}`,
      slug,
      nameAr: nameAr || nameEn,
      nameEn,
      descriptionAr: String(req.body?.descriptionAr || '').slice(0, 260),
      descriptionEn: String(req.body?.descriptionEn || '').slice(0, 260),
      imageUrl,
      sortOrder: clampInt(req.body?.sortOrder, 1, 999, store.categories.length + 1),
      active: req.body?.active !== false,
      createdAt: now,
      updatedAt: now,
    };
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, categories: [...store.categories, cat] }, sess.username, 'category.created', 'category', cat.id, `Created category ${cat.nameAr} (${cat.slug})`)
    );
    res.status(201).json(toAdminDemoPayload(updated));
  });

  app.put('/api/demo-cms/admin/categories/:id', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const idx = store.categories.findIndex((c) => c.id === req.params.id);
    if (idx < 0) { res.status(404).json({ error: 'القسم غير موجود.' }); return; }
    const prev = store.categories[idx];
    const imageUrl = req.body?.imageUrl !== undefined ? String(req.body.imageUrl || '') : prev.imageUrl || '';
    if (!isSafeCmsMediaUrl(imageUrl)) { res.status(400).json({ error: 'رابط صورة القسم غير صالح.' }); return; }
    const nextCat: Category = {
      ...prev,
      nameAr: typeof req.body?.nameAr === 'string' && req.body.nameAr.trim() ? req.body.nameAr.trim() : prev.nameAr,
      nameEn: typeof req.body?.nameEn === 'string' && req.body.nameEn.trim() ? req.body.nameEn.trim() : prev.nameEn,
      descriptionAr: typeof req.body?.descriptionAr === 'string' ? req.body.descriptionAr.slice(0, 260) : prev.descriptionAr,
      descriptionEn: typeof req.body?.descriptionEn === 'string' ? req.body.descriptionEn.slice(0, 260) : prev.descriptionEn,
      imageUrl,
      sortOrder: req.body?.sortOrder !== undefined ? clampInt(req.body.sortOrder, 1, 999, prev.sortOrder) : prev.sortOrder,
      active: typeof req.body?.active === 'boolean' ? req.body.active : prev.active,
      updatedAt: Date.now(),
    };
    const nextCats = [...store.categories];
    nextCats[idx] = nextCat;
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, categories: nextCats }, sess.username, 'category.updated', 'category', nextCat.id, `Updated category ${nextCat.nameAr}`)
    );
    res.json(toAdminDemoPayload(updated));
  });

  app.delete('/api/demo-cms/admin/categories/:id', (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const target = store.categories.find((c) => c.id === req.params.id);
    if (!target) { res.status(404).json({ error: 'القسم غير موجود.' }); return; }
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, categories: store.categories.filter((c) => c.id !== req.params.id) }, sess.username, 'category.deleted', 'category', target.id, `Deleted category ${target.nameAr}`)
    );
    res.json(toAdminDemoPayload(updated));
  });

  // Products CRUD
  const sanitizeIncomingProduct = (body: Record<string, unknown>, existing?: DemoProduct, defaultSort = 1): { ok: true; product: DemoProduct } | { ok: false; error: string } => {
    const nameAr = String(body.nameAr || existing?.nameAr || '').trim();
    const nameEn = String(body.nameEn || existing?.nameEn || nameAr).trim();
    if (!nameAr && !nameEn) return { ok: false, error: 'اسم المنتج مطلوب.' };
    const images = Array.isArray(body.images) ? body.images.map((x) => String(x || '')).filter(Boolean) : existing?.images || [];
    if (images.length === 0) return { ok: false, error: 'أضف صورة واحدة على الأقل للمنتج.' };
    if (!images.every((u) => isSafeCmsMediaUrl(u))) return { ok: false, error: 'إحدى صور المنتج غير صالحة أو غير آمنة.' };
    const videoUrl = body.videoUrl !== undefined ? String(body.videoUrl || '').trim() : existing?.videoUrl || '';
    if (videoUrl && !isSafeExternalLinkUrl(videoUrl)) return { ok: false, error: 'رابط الفيديو يجب أن يبدأ بـ https://' };
    const sellingPrice = clampInt(body.sellingPrice ?? existing?.sellingPrice, 0, 5000000, 0);
    const rawCompare = body.compareAtPrice !== undefined && body.compareAtPrice !== '' && body.compareAtPrice !== null
      ? clampInt(body.compareAtPrice, 0, 5000000, 0)
      : undefined;
    const status = body.status === 'draft' || body.status === 'archived' || body.status === 'active' ? body.status : existing?.status || 'active';
    const rawVariants = Array.isArray(body.variants) ? (body.variants as ProductVariant[]) : existing?.variants || [];
    const now = Date.now();
    const prodId = existing?.id || `prod-${now}-${crypto.randomBytes(3).toString('hex')}`;
    const variants: ProductVariant[] = (rawVariants.length > 0 ? rawVariants : [{
      id: `${prodId}-std`,
      colorNameAr: 'أساسي',
      colorNameEn: 'Signature',
      colorHex: '#151518',
      size: '50',
      skuSuffix: 'STD',
      available: true,
      stockQty: 5,
    }]).map((v, idx) => ({
      id: String(v.id || `${prodId}-v${idx}`).slice(0, 60),
      colorNameAr: String(v.colorNameAr || 'أساسي').slice(0, 60),
      colorNameEn: String(v.colorNameEn || 'Signature').slice(0, 60),
      colorHex: sanitizeHexColor(v.colorHex, '#151518'),
      size: String(v.size || 'STD').slice(0, 24),
      skuSuffix: String(v.skuSuffix || `V${idx}`).slice(0, 24),
      available: Boolean(v.available),
      priceDelta: clampInt(v.priceDelta, -50000, 500000, 0),
      barcode: v.barcode ? String(v.barcode).slice(0, 48) : undefined,
      variantImageUrl: v.variantImageUrl && isSafeCmsMediaUrl(v.variantImageUrl) ? v.variantImageUrl : undefined,
      stockQty: clampInt(v.stockQty, 0, 100000, 5),
    }));
    const totalStock = variants.reduce((s, v) => s + (v.stockQty || 0), 0);
    return {
      ok: true,
      product: {
        id: prodId,
        sku: String(body.sku || existing?.sku || `SUV-${now.toString().slice(-5)}`).slice(0, 40),
        slug: existing?.slug || `${slugifyDemoText(nameEn)}-${now.toString().slice(-4)}`,
        categorySlug: String(body.categorySlug || existing?.categorySlug || 'bespoke-suits').slice(0, 60),
        subcategory: body.subcategory ? String(body.subcategory).slice(0, 60) : existing?.subcategory,
        nameAr: nameAr.slice(0, 160),
        nameEn: nameEn.slice(0, 160),
        descriptionAr: String(body.descriptionAr ?? existing?.descriptionAr ?? '').slice(0, 1200),
        descriptionEn: String(body.descriptionEn ?? existing?.descriptionEn ?? '').slice(0, 1200),
        materialAr: String(body.materialAr ?? existing?.materialAr ?? '').slice(0, 200),
        materialEn: String(body.materialEn ?? existing?.materialEn ?? '').slice(0, 200),
        sellingPrice,
        compareAtPrice: rawCompare && rawCompare > sellingPrice ? rawCompare : undefined,
        available: typeof body.available === 'boolean' ? body.available : existing?.available ?? true,
        lowStock: totalStock <= 3,
        status,
        featured: typeof body.featured === 'boolean' ? body.featured : existing?.featured ?? false,
        isNewArrival: typeof body.isNewArrival === 'boolean' ? body.isNewArrival : existing?.isNewArrival ?? false,
        isBestSeller: typeof body.isBestSeller === 'boolean' ? body.isBestSeller : existing?.isBestSeller ?? false,
        tryOnEligible: typeof body.tryOnEligible === 'boolean' ? body.tryOnEligible : existing?.tryOnEligible ?? true,
        tryOnCategory: ['tops', 'bottoms', 'one-pieces', 'auto'].includes(String(body.tryOnCategory)) ? (body.tryOnCategory as 'tops' | 'bottoms' | 'one-pieces' | 'auto') : existing?.tryOnCategory || 'tops',
        tryOnGarmentImageUrl: body.tryOnGarmentImageUrl && isSafeCmsMediaUrl(body.tryOnGarmentImageUrl) ? String(body.tryOnGarmentImageUrl) : images[0],
        occasionSlugs: Array.isArray(body.occasionSlugs) ? body.occasionSlugs.map((s) => String(s)) : existing?.occasionSlugs || [],
        sizeChartId: body.sizeChartId ? String(body.sizeChartId) : existing?.sizeChartId,
        model3dType: existing?.model3dType || 'none',
        images: images.slice(0, 8),
        videoUrl: videoUrl || undefined,
        sortOrder: clampInt(body.sortOrder ?? existing?.sortOrder, 1, 9999, defaultSort),
        stockQuantity: totalStock,
        variants,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      },
    };
  };

  app.post('/api/demo-cms/admin/products', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const parsed = sanitizeIncomingProduct(req.body || {}, undefined, store.products.length + 1);
    if (!parsed.ok) { res.status(400).json({ error: parsed.error }); return; }
    const defaultWh = store.warehouses.find((w) => w.isDefault) || store.warehouses[0];
    const nextInv = { ...store.inventory };
    if (defaultWh) {
      for (const v of parsed.product.variants) {
        nextInv[`${defaultWh.id}__${parsed.product.id}__${v.id}`] = { physical: v.stockQty || 0, reserved: 0 };
      }
    }
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, products: [parsed.product, ...store.products], inventory: nextInv }, sess.username, 'product.created', 'product', parsed.product.id, `Created product ${parsed.product.nameAr} (${parsed.product.sellingPrice} EGP)`)
    );
    res.status(201).json(toAdminDemoPayload(updated));
  });

  app.put('/api/demo-cms/admin/products/:id', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const idx = store.products.findIndex((p) => p.id === req.params.id);
    if (idx < 0) { res.status(404).json({ error: 'المنتج غير موجود.' }); return; }
    const existing = store.products[idx];
    const parsed = sanitizeIncomingProduct(req.body || {}, existing, existing.sortOrder || idx + 1);
    if (!parsed.ok) { res.status(400).json({ error: parsed.error }); return; }
    const nextProducts = [...store.products];
    nextProducts[idx] = parsed.product;
    const defaultWh = store.warehouses.find((w) => w.isDefault) || store.warehouses[0];
    const nextInv = { ...store.inventory };
    if (defaultWh) {
      for (const v of parsed.product.variants) {
        const k = `${defaultWh.id}__${parsed.product.id}__${v.id}`;
        nextInv[k] = { physical: v.stockQty || 0, reserved: nextInv[k]?.reserved || 0 };
      }
    }
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, products: nextProducts, inventory: nextInv }, sess.username, 'product.updated', 'product', parsed.product.id, `Updated product ${parsed.product.nameAr} (${parsed.product.sellingPrice} EGP, status: ${parsed.product.status})`)
    );
    res.json(toAdminDemoPayload(updated));
  });

  app.delete('/api/demo-cms/admin/products/:id', (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const target = store.products.find((p) => p.id === req.params.id);
    if (!target) { res.status(404).json({ error: 'المنتج غير موجود.' }); return; }
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, products: store.products.filter((p) => p.id !== req.params.id) }, sess.username, 'product.deleted', 'product', target.id, `Deleted product ${target.nameAr}`)
    );
    res.json(toAdminDemoPayload(updated));
  });

  // Media Library CRUD
  app.post('/api/demo-cms/admin/media', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const url = String(req.body?.url || '').trim();
    if (!url || !isSafeCmsMediaUrl(url)) { res.status(400).json({ error: 'صيغة أو رابط الصورة غير صالح.' }); return; }
    const slot = ['product', 'hero', 'banner', 'logo', 'category'].includes(String(req.body?.slot))
      ? (String(req.body.slot) as MediaAsset['slot'])
      : 'product';
    const store = loadDemoCmsStore(__dirname);
    const asset: MediaAsset = {
      id: `media-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      url,
      fileName: String(req.body?.fileName || `asset-${Date.now()}.jpg`).slice(0, 120),
      slot,
      altAr: String(req.body?.altAr || '').slice(0, 140),
      altEn: String(req.body?.altEn || '').slice(0, 140),
      uploadedBy: sess.username,
      createdAt: Date.now(),
    };
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, media: [asset, ...store.media] }, sess.username, 'media.added', 'media', asset.id, `Added media ${asset.fileName}`)
    );
    res.status(201).json(toAdminDemoPayload(updated));
  });

  app.delete('/api/demo-cms/admin/media/:id', (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, media: store.media.filter((m) => m.id !== req.params.id) }, sess.username, 'media.deleted', 'media', req.params.id, 'Removed media item')
    );
    res.json(toAdminDemoPayload(updated));
  });

  // Promotions CRUD
  app.post('/api/demo-cms/admin/promotions', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const code = String(req.body?.code || `SUV${Date.now().toString().slice(-4)}`).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code) { res.status(400).json({ error: 'كود الخصم مطلوب.' }); return; }
    if (store.promotions.some((p) => p.code.toUpperCase() === code)) { res.status(409).json({ error: 'كود الخصم موجود بالفعل.' }); return; }
    const type = req.body?.type === 'fixed' ? 'fixed' : 'percentage';
    const promo: Promotion = {
      id: `promo-${Date.now()}`,
      code,
      titleAr: String(req.body?.titleAr || `عرض ${code}`).slice(0, 140),
      titleEn: String(req.body?.titleEn || `Offer ${code}`).slice(0, 140),
      type,
      value: type === 'percentage' ? clampInt(req.body?.value, 1, 95, 10) : clampInt(req.body?.value, 1, 500000, 500),
      minOrderEgp: clampInt(req.body?.minOrderEgp, 0, 5000000, 0),
      startsAt: req.body?.startsAt ? String(req.body.startsAt).slice(0, 20) : undefined,
      endsAt: req.body?.endsAt ? String(req.body.endsAt).slice(0, 20) : undefined,
      maxTotalRedemptions: req.body?.maxTotalRedemptions ? clampInt(req.body.maxTotalRedemptions, 1, 1000000, 100) : undefined,
      maxDiscountEgp: req.body?.maxDiscountEgp ? clampInt(req.body.maxDiscountEgp, 1, 500000, 5000) : undefined,
      active: req.body?.active !== false,
      usageCount: 0,
      source: 'marketing_campaign',
      issuedBy: sess.username,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, promotions: [promo, ...store.promotions] }, sess.username, 'promo.created', 'promotion', promo.code, `Created promo ${promo.code}`)
    );
    res.status(201).json(toAdminDemoPayload(updated));
  });

  app.put('/api/demo-cms/admin/promotions/:id', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const idx = store.promotions.findIndex((p) => p.id === req.params.id);
    if (idx < 0) { res.status(404).json({ error: 'العرض غير موجود.' }); return; }
    const prev = store.promotions[idx];
    const nextPromos = [...store.promotions];
    nextPromos[idx] = {
      ...prev,
      active: typeof req.body?.active === 'boolean' ? req.body.active : prev.active,
      titleAr: typeof req.body?.titleAr === 'string' ? req.body.titleAr.slice(0, 140) : prev.titleAr,
      titleEn: typeof req.body?.titleEn === 'string' ? req.body.titleEn.slice(0, 140) : prev.titleEn,
      value: req.body?.value !== undefined ? clampInt(req.body.value, 1, prev.type === 'percentage' ? 95 : 500000, prev.value) : prev.value,
      minOrderEgp: req.body?.minOrderEgp !== undefined ? clampInt(req.body.minOrderEgp, 0, 5000000, prev.minOrderEgp) : prev.minOrderEgp,
      startsAt: req.body?.startsAt !== undefined ? String(req.body.startsAt || '').slice(0, 20) || undefined : prev.startsAt,
      endsAt: req.body?.endsAt !== undefined ? String(req.body.endsAt || '').slice(0, 20) || undefined : prev.endsAt,
      updatedAt: Date.now(),
    };
    const updated = saveDemoCmsStore(__dirname, pushDemoAudit({ ...store, promotions: nextPromos }, sess.username, 'promo.updated', 'promotion', prev.code, `Updated promo ${prev.code}`));
    res.json(toAdminDemoPayload(updated));
  });

  app.delete('/api/demo-cms/admin/promotions/:id', (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const updated = saveDemoCmsStore(__dirname, pushDemoAudit({ ...store, promotions: store.promotions.filter((p) => p.id !== req.params.id) }, sess.username, 'promo.deleted', 'promotion', req.params.id, 'Deleted promo'));
    res.json(toAdminDemoPayload(updated));
  });

  // Shipping Zones CRUD
  app.post('/api/demo-cms/admin/shipping', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
    const nameAr = String(req.body?.nameAr || '').trim();
    if (!code || !nameAr) { res.status(400).json({ error: 'كود واسم المحافظة مطلوبان.' }); return; }
    if (store.shippingZones.some((z) => z.code === code)) { res.status(409).json({ error: 'المحافظة موجودة بالفعل.' }); return; }
    const zone: ShippingZone = {
      id: `zone-${code}`,
      code,
      nameAr: nameAr.slice(0, 80),
      nameEn: String(req.body?.nameEn || nameAr).slice(0, 80),
      feeEgp: clampInt(req.body?.feeEgp, 0, 10000, 80),
      etaAr: String(req.body?.etaAr || '2-4 أيام عمل').slice(0, 80),
      etaEn: String(req.body?.etaEn || '2-4 business days').slice(0, 80),
      active: req.body?.active !== false,
      sortOrder: store.shippingZones.length + 1,
      updatedAt: Date.now(),
    };
    const updated = saveDemoCmsStore(__dirname, pushDemoAudit({ ...store, shippingZones: [...store.shippingZones, zone] }, sess.username, 'shipping.created', 'shipping', zone.code, `Added zone ${zone.nameAr}`));
    res.status(201).json(toAdminDemoPayload(updated));
  });

  app.put('/api/demo-cms/admin/shipping/:id', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const idx = store.shippingZones.findIndex((z) => z.id === req.params.id);
    if (idx < 0) { res.status(404).json({ error: 'منطقة الشحن غير موجودة.' }); return; }
    const prev = store.shippingZones[idx];
    const nextZones = [...store.shippingZones];
    nextZones[idx] = {
      ...prev,
      nameAr: typeof req.body?.nameAr === 'string' && req.body.nameAr.trim() ? req.body.nameAr.trim() : prev.nameAr,
      nameEn: typeof req.body?.nameEn === 'string' && req.body.nameEn.trim() ? req.body.nameEn.trim() : prev.nameEn,
      feeEgp: req.body?.feeEgp !== undefined ? clampInt(req.body.feeEgp, 0, 10000, prev.feeEgp) : prev.feeEgp,
      etaAr: typeof req.body?.etaAr === 'string' ? req.body.etaAr.slice(0, 80) : prev.etaAr,
      etaEn: typeof req.body?.etaEn === 'string' ? req.body.etaEn.slice(0, 80) : prev.etaEn,
      active: typeof req.body?.active === 'boolean' ? req.body.active : prev.active,
      updatedAt: Date.now(),
    };
    const updated = saveDemoCmsStore(__dirname, pushDemoAudit({ ...store, shippingZones: nextZones }, sess.username, 'shipping.updated', 'shipping', prev.code, `Updated shipping ${prev.nameAr}`));
    res.json(toAdminDemoPayload(updated));
  });

  app.delete('/api/demo-cms/admin/shipping/:id', (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const updated = saveDemoCmsStore(__dirname, pushDemoAudit({ ...store, shippingZones: store.shippingZones.filter((z) => z.id !== req.params.id) }, sess.username, 'shipping.deleted', 'shipping', req.params.id, 'Removed shipping zone'));
    res.json(toAdminDemoPayload(updated));
  });

  // Orders management
  app.patch('/api/demo-cms/admin/orders/:id/status', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const status = String(req.body?.status || '') as OrderStatus;
    if (!['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'].includes(status)) {
      res.status(400).json({ error: 'حالة الطلب غير صالحة.' });
      return;
    }
    const store = loadDemoCmsStore(__dirname);
    const idx = store.orders.findIndex((o) => o.id === req.params.id);
    if (idx < 0) { res.status(404).json({ error: 'الطلب غير موجود.' }); return; }
    const prev = store.orders[idx];
    const labelMap: Record<OrderStatus, { ar: string; en: string }> = {
      pending: { ar: 'قيد المراجعة', en: 'Pending review' },
      confirmed: { ar: 'تم تأكيد الطلب التجريبي', en: 'Demo order confirmed' },
      shipped: { ar: 'تم التجهيز والشحن (تجريبي)', en: 'Dispatched (Demo)' },
      delivered: { ar: 'تم التسليم بنجاح (تجريبي)', en: 'Delivered (Demo)' },
      cancelled: { ar: 'تم إلغاء الطلب التجريبي', en: 'Demo order cancelled' },
    };
    const nextOrders = [...store.orders];
    nextOrders[idx] = {
      ...prev,
      status,
      statusHistory: [
        ...prev.statusHistory,
        {
          status,
          noteAr: String(req.body?.noteAr || labelMap[status].ar).slice(0, 200),
          noteEn: String(req.body?.noteEn || labelMap[status].en).slice(0, 200),
          actor: sess.username,
          at: new Date().toISOString(),
        },
      ],
      updatedAt: Date.now(),
    };
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, orders: nextOrders }, sess.username, 'order.status_updated', 'order', prev.orderNumber, `Order ${prev.orderNumber} -> ${status}`)
    );
    res.json(toAdminDemoPayload(updated));
  });

  app.delete('/api/demo-cms/admin/orders/:id', (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const target = store.orders.find((o) => o.id === req.params.id);
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, orders: store.orders.filter((o) => o.id !== req.params.id) }, sess.username, 'order.deleted', 'order', target?.orderNumber || req.params.id, 'Deleted demo order')
    );
    res.json(toAdminDemoPayload(updated));
  });

  // Inventory adjustment
  app.put('/api/demo-cms/admin/inventory', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const { warehouseId, productId, variantId, physical, reason } = req.body || {};
    if (!warehouseId || !productId || !variantId) { res.status(400).json({ error: 'بيانات المخزون غير مكتملة.' }); return; }
    const store = loadDemoCmsStore(__dirname);
    const key = `${warehouseId}__${productId}__${variantId}`;
    const prevCell = store.inventory[key] || { physical: 0, reserved: 0 };
    const nextPhys = clampInt(physical, 0, 100000, prevCell.physical);
    const nextInv = { ...store.inventory, [key]: { physical: nextPhys, reserved: prevCell.reserved } };
    const prod = store.products.find((p) => p.id === productId);
    const variant = prod?.variants.find((v) => v.id === variantId);
    const nextProducts = store.products.map((p) => {
      if (p.id !== productId) return p;
      const nextVars = p.variants.map((v) => (v.id === variantId ? { ...v, stockQty: nextPhys, available: nextPhys > 0 } : v));
      return { ...p, variants: nextVars, stockQuantity: nextVars.reduce((s, v) => s + (v.stockQty || 0), 0) };
    });
    const mv = {
      id: `mv-${Date.now()}`,
      productId: String(productId),
      productName: prod?.nameAr || String(productId),
      variantId: String(variantId),
      size: variant?.size || '',
      color: variant?.colorNameAr || '',
      warehouseId: String(warehouseId),
      type: 'adjust' as const,
      quantityDelta: nextPhys - prevCell.physical,
      physicalAfter: nextPhys,
      reservedAfter: prevCell.reserved,
      reason: String(reason || 'Manual adjustment').slice(0, 120),
      actor: sess.username,
      createdAt: Date.now(),
    };
    const updated = saveDemoCmsStore(
      __dirname,
      pushDemoAudit({ ...store, products: nextProducts, inventory: nextInv, stockMovements: [mv, ...store.stockMovements].slice(0, 300) }, sess.username, 'inventory.adjusted', 'inventory', key, `Set stock to ${nextPhys}`)
    );
    res.json(toAdminDemoPayload(updated));
  });

  // Customers management
  app.patch('/api/demo-cms/admin/customers/:id', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const idx = store.customers.findIndex((c) => c.id === req.params.id);
    if (idx < 0) { res.status(404).json({ error: 'العميل غير موجود.' }); return; }
    const nextCustomers = [...store.customers];
    nextCustomers[idx] = {
      ...nextCustomers[idx],
      active: typeof req.body?.active === 'boolean' ? req.body.active : nextCustomers[idx].active,
      notes: typeof req.body?.notes === 'string' ? req.body.notes.slice(0, 300) : nextCustomers[idx].notes,
      updatedAt: Date.now(),
    };
    const updated = saveDemoCmsStore(__dirname, pushDemoAudit({ ...store, customers: nextCustomers }, sess.username, 'customer.updated', 'customer', req.params.id, 'Updated demo customer record'));
    res.json(toAdminDemoPayload(updated));
  });

  // Occasions & Reward Config
  app.put('/api/demo-cms/admin/occasions', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    const store = loadDemoCmsStore(__dirname);
    const nextOcc = Array.isArray(req.body?.occasions) ? req.body.occasions : store.occasions;
    const nextReward = req.body?.rewardConfig && typeof req.body.rewardConfig === 'object' ? { ...store.rewardConfig, ...req.body.rewardConfig } : store.rewardConfig;
    const updated = saveDemoCmsStore(__dirname, pushDemoAudit({ ...store, occasions: nextOcc, rewardConfig: nextReward }, sess.username, 'occasions.updated', 'occasions', 'all', 'Updated occasions & rewards config'));
    res.json(toAdminDemoPayload(updated));
  });

  // Admin accounts management (scrypt hashed, super_admin enforced)
  app.post('/api/demo-cms/admin/admins', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    if (getDemoAdminRole(sess.username) !== 'super_admin') {
      res.status(403).json({ error: 'هذه الصلاحية للمدير العام فقط.' });
      return;
    }
    const username = String(req.body?.username || '').trim();
    const displayName = String(req.body?.displayName || username).trim();
    const password = String(req.body?.password || '');
    const role: AdminRole = req.body?.role === 'super_admin' || req.body?.role === 'staff' ? req.body.role : 'manager';
    if (username.length < 2 || username.length > 48) { res.status(400).json({ error: 'اسم المستخدم غير صالح.' }); return; }
    if (password.length < 6 || password.length > 128) { res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.' }); return; }
    const store = loadDemoCmsStore(__dirname);
    if (store.admins.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
      res.status(409).json({ error: 'اسم المستخدم موجود بالفعل.' });
      return;
    }
    const { salt, hashHex } = hashPassword(password);
    const now = Date.now();
    const rec: DemoAdminCredentialRecord = {
      id: `adm-${now}-${crypto.randomBytes(2).toString('hex')}`,
      username,
      displayName: displayName.slice(0, 80),
      role,
      active: true,
      salt,
      hashHex,
      createdAt: now,
      updatedAt: now,
    };
    const updated = saveDemoCmsStore(__dirname, pushDemoAudit({ ...store, admins: [...store.admins, rec] }, sess.username, 'admin.created', 'admin', rec.id, `Added demo admin ${username} (${role})`));
    res.status(201).json(toAdminDemoPayload(updated));
  });

  app.patch('/api/demo-cms/admin/admins/:id', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    if (getDemoAdminRole(sess.username) !== 'super_admin') {
      res.status(403).json({ error: 'هذه الصلاحية للمدير العام فقط.' });
      return;
    }
    const store = loadDemoCmsStore(__dirname);
    const idx = store.admins.findIndex((a) => a.id === req.params.id);
    if (idx < 0) { res.status(404).json({ error: 'الحساب غير موجود.' }); return; }
    const nextAdmins = [...store.admins];
    const target = nextAdmins[idx];
    const nextActive = typeof req.body?.active === 'boolean' ? req.body.active : target.active;
    if (!nextActive && target.role === 'super_admin') {
      const otherActiveSuper = nextAdmins.filter((a) => a.id !== target.id && a.active && a.role === 'super_admin').length;
      if (otherActiveSuper === 0) {
        res.status(400).json({ error: 'لا يمكن تعطيل آخر مدير عام في النظام.' });
        return;
      }
    }
    nextAdmins[idx] = {
      ...target,
      active: nextActive,
      role: req.body?.role === 'super_admin' || req.body?.role === 'manager' || req.body?.role === 'staff' ? req.body.role : target.role,
      updatedAt: Date.now(),
    };
    const updated = saveDemoCmsStore(__dirname, pushDemoAudit({ ...store, admins: nextAdmins }, sess.username, 'admin.updated', 'admin', target.id, `Updated admin ${target.username}`));
    res.json(toAdminDemoPayload(updated));
  });

  // Safe isolated Demo Reset (NEVER touches Firebase or production data!)
  app.post('/api/demo-cms/admin/reset', cmsJson, (req: Request, res: Response) => {
    const sess = requireDemoAdmin(req, res);
    if (!sess) return;
    if (req.body?.confirm !== 'RESET_SUVARI_DEMO') {
      res.status(400).json({ error: 'Confirmation token required (RESET_SUVARI_DEMO).' });
      return;
    }
    const resetStore = resetDemoCmsStore(__dirname);
    res.json({ ok: true, state: toAdminDemoPayload(resetStore) });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('/{*splat}', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`SUVARI server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
