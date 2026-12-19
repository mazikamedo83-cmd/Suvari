import crypto from 'node:crypto';
import {
  detectImageMimeFromMagicBytes,
  sanitizeEngineErrorText,
  validateBase64ImageWithMagic,
  validateSelfHostEngineUrl,
} from './selfhostVtonValidation.ts';

export type TryOnProviderId = 'tryoncloud' | 'demo-idm-vton' | 'selfhost-fashn-v15' | 'fashn-cloud';
export type TryOnProviderMode = 'auto' | 'tryoncloud' | 'demo' | 'selfhost' | 'fashn';
export type EngineHealthStatus = 'connected' | 'disconnected' | 'quota_exceeded';

export interface UnifiedTryOnRequest {
  personImageDataUrl: string;
  garmentImageDataUrl: string;
  garmentDescription: string;
  category: 'tops' | 'bottoms' | 'one-pieces';
  garmentPhotoType: 'model' | 'flat-lay';
  idempotencyKey?: string;
  customerId?: string;
}

export interface UnifiedTryOnResult {
  ok: boolean;
  provider: TryOnProviderId;
  outputImage?: string;
  externalResultId?: string;
  creditWasFree?: boolean;
  durationMs: number;
  errorCode?: string;
  error?: string;
  quotaExceeded?: boolean;
  retryAfterSec?: number;
  /** True when the failure happened before/without consuming an upstream credit. */
  chargeRefundedOrNone?: boolean;
}

export interface ProviderStatusInfo {
  provider: TryOnProviderId;
  kind: 'demo' | 'selfhost' | 'cloud';
  configured: boolean;
  status: EngineHealthStatus;
  gpuAvailable: boolean;
  nameAr: string;
  nameEn: string;
  billingRequired: boolean;
  licenseNoteAr: string;
  licenseNoteEn: string;
  retentionNoteAr: string;
  retentionNoteEn: string;
  limitsNoteAr: string;
  limitsNoteEn: string;
  officialDocsUrl?: string;
  latencyP50Ms?: number | null;
  latencyP90Ms?: number | null;
  successRate?: number | null;
}

export interface TryOnCloudCreditsInfo {
  ok: boolean;
  creditsRemaining: number;
  freeRemaining: number;
  purchasedRemaining: number;
  purchasedTotal: number;
  spendsFrom: 'free_allowance' | 'purchased' | 'unknown';
  errorCode?: string;
  error?: string;
}

export const DEFAULT_TRYONCLOUD_BASE = 'https://www.tryoncloud.com/api/v1';
const IDM_VTON_BASE = 'https://yisol-idm-vton.hf.space';
const FASHN_API_BASE = 'https://api.fashn.ai/v1';

/**
 * Validates VTON_API_BASE_URL — strictly allows HTTPS endpoints only (prevents SSRF to plain HTTP/internal targets).
 */
export function validateTryOnCloudBaseUrl(raw?: string): { ok: true; url: string } | { ok: false; error: string } {
  const cleaned = (raw || DEFAULT_TRYONCLOUD_BASE).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'VTON_API_BASE_URL must use HTTPS.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return { ok: false, error: 'VTON_API_BASE_URL cannot point to a private or loopback host.' };
    }
    return { ok: true, url: cleaned };
  } catch {
    return { ok: false, error: 'Invalid VTON_API_BASE_URL.' };
  }
}

/**
 * Selects the active Try-On provider purely from backend config + optional admin override.
 * Moving from TryOnCloud / Demo to FASHN AI or Self-Hosted requires ONLY changing VTON_PROVIDER
 * and its server-side key — zero frontend rebuild needed.
 */
export function selectActiveProvider(env: {
  providerMode?: string;
  tryOnCloudApiKey?: string;
  tryOnCloudBaseUrl?: string;
  selfHostUrl?: string;
  selfHostToken?: string;
  fashnApiKey?: string;
  demoMode?: boolean;
}): TryOnProviderId {
  const rawMode = (env.providerMode || 'auto').trim().toLowerCase() as TryOnProviderMode;
  const tryOnCloudReady =
    Boolean((env.tryOnCloudApiKey || '').trim()) &&
    validateTryOnCloudBaseUrl(env.tryOnCloudBaseUrl).ok;
  const selfHostReady =
    validateSelfHostEngineUrl(env.selfHostUrl || '').ok &&
    (env.selfHostToken || '').trim().length >= 16;
  const fashnReady = Boolean((env.fashnApiKey || '').trim()) && !env.demoMode;

  if (rawMode === 'tryoncloud') return 'tryoncloud';
  if (rawMode === 'selfhost') return 'selfhost-fashn-v15';
  if (rawMode === 'fashn') return 'fashn-cloud';
  if (rawMode === 'demo') return 'demo-idm-vton';

  // Auto priority:
  // 1) TryOnCloud (free 10 tries, zero card, strict free-allowance guard in DEMO_MODE)
  // 2) Self-hosted local GPU server (zero API cost)
  // 3) Official FASHN Cloud API (only when DEMO_MODE=false)
  // 4) Free temporary IDM-VTON ZeroGPU prototype (non-commercial demo only)
  if (tryOnCloudReady) return 'tryoncloud';
  if (selfHostReady) return 'selfhost-fashn-v15';
  if (fashnReady) return 'fashn-cloud';
  return 'demo-idm-vton';
}

export function getProviderMetadata(
  provider: TryOnProviderId
): Omit<ProviderStatusInfo, 'configured' | 'status' | 'gpuAvailable'> {
  if (provider === 'tryoncloud') {
    return {
      provider,
      kind: 'cloud',
      nameAr: 'TryOnCloud API الرسمي (الخطة المجانية — 10 تجارب بدون بطاقة)',
      nameEn: 'TryOnCloud Official API (Free Allowance — 10 Try-Ons, No Card)',
      billingRequired: false,
      officialDocsUrl: 'https://www.tryoncloud.com/docs',
      licenseNoteAr: 'حساب مجاني يشمل 10 تجارب قياس افتراضي بدون بطاقة بنكية وبدون علامة مائية، ويُفعَّل قفل منع أي استهلاك مدفوع تلقائياً أثناء وضع التجربة.',
      licenseNoteEn: 'Includes 10 free try-ons on signup with no credit card and no watermark. Paid credit consumption is strictly blocked in demo mode.',
      retentionNoteAr: 'بحسب سياسة خصوصية TryOnCloud الرسمية: يعالج Developer API الصور في الذاكرة دون تخزين دائم افتراضياً ولا تُستخدم لتدريب النماذج؛ لكن Google Cloud (مضيف النموذج) يحتفظ ببيانات الطلب حتى 55 يوماً لرصد إساءة الاستخدام فقط.',
      retentionNoteEn: 'Per TryOnCloud Privacy Policy: the Developer API processes photos in-memory without persistent storage by default and never trains AI models; however, Google Cloud (model host) retains request data up to 55 days strictly for abuse detection.',
      limitsNoteAr: '10 تجارب مجانية فعلية (مع استرداد تلقائي لأي محاولة فاشلة) + متوسط زمن 13–19 ثانية. يتم الإيقاف الآمن فور انتهاء الرصيد المجاني.',
      limitsNoteEn: '10 free real try-ons (failed attempts refunded automatically), ~13–19s typical latency. Safe-stops immediately once free allowance is exhausted.',
    };
  }
  if (provider === 'selfhost-fashn-v15') {
    return {
      provider,
      kind: 'selfhost',
      nameAr: 'محرك SUVARI المحلي (FASHN VTON v1.5)',
      nameEn: 'SUVARI Self-Hosted Engine (FASHN VTON v1.5)',
      billingRequired: false,
      officialDocsUrl: 'https://github.com/fashn-AI/fashn-vton-1.5',
      licenseNoteAr: 'النموذج الأساسي وDWPose وYOLOX برخصة Apache-2.0. تنبيه: وحدة fashn-human-parser ترث رخصة NVIDIA غير التجارية (راجعها قبل الإطلاق العام).',
      licenseNoteEn: 'Core/DWPose/YOLOX are Apache-2.0. Note: fashn-human-parser inherits NVIDIA non-commercial license.',
      retentionNoteAr: 'تُعالج الصور في ذاكرة سيرفر المحل فقط وتُحذف فور انتهاء الطلب، وتنتهي صلاحية النتيجة المؤقتة تلقائياً.',
      retentionNoteEn: 'Processed strictly on your local GPU server memory and deleted right after completion.',
      limitsNoteAr: 'بدون حدود مدفوعة خارجية — محدودة فقط بقدرة كرت الشاشة وإعدادات لوحة الإدارة.',
      limitsNoteEn: 'No external paid quota — bounded only by your GPU and admin limits.',
    };
  }
  if (provider === 'fashn-cloud') {
    return {
      provider,
      kind: 'cloud',
      nameAr: 'FASHN AI API الرسمي (سحابي — مدفوع)',
      nameEn: 'Official FASHN AI Cloud API (Commercial)',
      billingRequired: true,
      officialDocsUrl: 'https://docs.fashn.ai/',
      licenseNoteAr: 'خدمة تجارية مرخصة عبر مفتاح API رسمي (يُفعَّل فقط عند إيقاف VTON_DEMO_MODE وإضافة مفتاحك).',
      licenseNoteEn: 'Commercial API service via official FASHN API key (only active when VTON_DEMO_MODE=false).',
      retentionNoteAr: 'تُعالج عبر خوادم FASHN AI وفق سياسة الاحتفاظ الخاصة بهم، وتُحذف النتيجة المؤقتة من خادم SUVARI تلقائياً.',
      retentionNoteEn: 'Processed via FASHN AI under their documented retention policy; temporary copy expires on SUVARI.',
      limitsNoteAr: 'حسب رصيد الكريدت الفعلي في حساب FASHN AI.',
      limitsNoteEn: 'Governed by live FASHN AI credit balance.',
    };
  }
  return {
    provider: 'demo-idm-vton',
    kind: 'demo',
    nameAr: 'محرك العرض التجريبي المؤقت (IDM-VTON · Hugging Face ZeroGPU)',
    nameEn: 'Temporary Demo Provider (IDM-VTON · Hugging Face ZeroGPU)',
    billingRequired: false,
    officialDocsUrl: 'https://huggingface.co/spaces/yisol/IDM-VTON',
    licenseNoteAr: 'رخصة CC BY-NC-SA 4.0 — مخصصة للعرض التجريبي والبحث غير التجاري فقط. انتقل إلى TryOnCloud أو السيرفر المحلي أو FASHN AI قبل الإطلاق التجاري.',
    licenseNoteEn: 'CC BY-NC-SA 4.0 — non-commercial demo/evaluation only. Switch to TryOnCloud, Self-Hosted, or FASHN AI before commercial launch.',
    retentionNoteAr: 'تنبيه صريح: في وضع العرض المؤقت تُرسل الصورة إلى مساحة عامة خارجية على Hugging Face ZeroGPU، لذا لا يمكننا ضمان الحذف الفوري لديهم. لا ترفع صوراً حساسة. يتم حذف النتيجة المؤقتة من خادم SUVARI تلقائياً أو عند ضغط زر الحذف.',
    retentionNoteEn: 'Honest notice: the temporary demo sends images to a public Hugging Face ZeroGPU Space; upstream deletion is not guaranteed. Do not upload sensitive photos. SUVARI clears its temporary copy automatically or on delete.',
    limitsNoteAr: 'حصة مجانية مشتركة على ZeroGPU (~20–40 ثانية للصورة) وقد تتأخر أو تتوقف مؤقتاً عند ضغط الاستخدام.',
    limitsNoteEn: 'Shared free ZeroGPU quota (~20–40s per image); may queue or hit temporary rate limits.',
  };
}

function dataUrlToBuffer(dataUrl: string): { buf: Buffer; mime: string; ext: string } | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!m) return null;
  const mime = m[1];
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  return { buf: Buffer.from(m[2], 'base64'), mime, ext };
}

export function sha256Short(dataUrl: string): string {
  const parsed = dataUrlToBuffer(dataUrl);
  if (!parsed) return crypto.createHash('sha256').update(dataUrl).digest('hex').slice(0, 16);
  return crypto.createHash('sha256').update(parsed.buf).digest('hex').slice(0, 16);
}

/* =========================================================================
 * TRYONCLOUD OFFICIAL API ADAPTER (OpenAPI 3.1.0: https://www.tryoncloud.com/api/v1/openapi.json)
 * ========================================================================= */
export async function probeTryOnCloudPublicStatus(
  baseUrlRaw?: string
): Promise<{ status: EngineHealthStatus; p50Ms: number | null; p90Ms: number | null; successRate: number | null }> {
  const valid = validateTryOnCloudBaseUrl(baseUrlRaw);
  if (!valid.ok) {
    return { status: 'disconnected', p50Ms: null, p90Ms: null, successRate: null };
  }
  try {
    const res = await fetch(`${valid.url}/status`, { signal: AbortSignal.timeout(6_000) });
    if (res.status === 429) return { status: 'quota_exceeded', p50Ms: null, p90Ms: null, successRate: null };
    if (!res.ok) return { status: 'disconnected', p50Ms: null, p90Ms: null, successRate: null };
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      p50_ms?: number | null;
      p90_ms?: number | null;
      success_rate?: number | null;
    };
    return {
      status: data.ok ? 'connected' : 'disconnected',
      p50Ms: typeof data.p50_ms === 'number' ? data.p50_ms : null,
      p90Ms: typeof data.p90_ms === 'number' ? data.p90_ms : null,
      successRate: typeof data.success_rate === 'number' ? data.success_rate : null,
    };
  } catch {
    return { status: 'disconnected', p50Ms: null, p90Ms: null, successRate: null };
  }
}

export async function fetchTryOnCloudCredits(
  apiKey: string,
  baseUrlRaw?: string
): Promise<TryOnCloudCreditsInfo> {
  const valid = validateTryOnCloudBaseUrl(baseUrlRaw);
  if (!valid.ok) {
    return {
      ok: false,
      creditsRemaining: 0,
      freeRemaining: 0,
      purchasedRemaining: 0,
      purchasedTotal: 0,
      spendsFrom: 'unknown',
      errorCode: 'INVALID_BASE_URL',
      error: valid.error,
    };
  }
  if (!apiKey.trim()) {
    return {
      ok: false,
      creditsRemaining: 0,
      freeRemaining: 0,
      purchasedRemaining: 0,
      purchasedTotal: 0,
      spendsFrom: 'unknown',
      errorCode: 'NO_KEY',
      error: 'مفتاح VTON_API_KEY الخاص بـ TryOnCloud غير مضبوط على السيرفر.',
    };
  }
  try {
    const res = await fetch(`${valid.url}/credits`, {
      headers: { 'X-API-KEY': apiKey.trim() },
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as {
      credits_remaining?: number;
      free_remaining?: number;
      purchased_remaining?: number;
      purchased_total?: number;
      spends_from?: string;
      code?: string;
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        creditsRemaining: 0,
        freeRemaining: 0,
        purchasedRemaining: 0,
        purchasedTotal: 0,
        spendsFrom: 'unknown',
        errorCode: body.code || `HTTP_${res.status}`,
        error: sanitizeEngineErrorText(body.error || 'تعذر التحقق من رصيد TryOnCloud.'),
      };
    }
    const spendsFrom =
      body.spends_from === 'free_allowance' || body.spends_from === 'purchased'
        ? body.spends_from
        : 'unknown';
    return {
      ok: true,
      creditsRemaining: Math.max(0, Number(body.credits_remaining) || 0),
      freeRemaining: Math.max(0, Number(body.free_remaining) || 0),
      purchasedRemaining: Math.max(0, Number(body.purchased_remaining) || 0),
      purchasedTotal: Math.max(0, Number(body.purchased_total) || 0),
      spendsFrom,
    };
  } catch {
    return {
      ok: false,
      creditsRemaining: 0,
      freeRemaining: 0,
      purchasedRemaining: 0,
      purchasedTotal: 0,
      spendsFrom: 'unknown',
      errorCode: 'UNREACHABLE',
      error: 'تعذر الوصول إلى خادم TryOnCloud للتحقق من الرصيد.',
    };
  }
}

export async function deleteTryOnCloudResult(
  resultId: string,
  apiKey: string,
  baseUrlRaw?: string
): Promise<boolean> {
  if (!resultId || !apiKey.trim()) return false;
  const valid = validateTryOnCloudBaseUrl(baseUrlRaw);
  if (!valid.ok) return false;
  try {
    const res = await fetch(`${valid.url}/results/${encodeURIComponent(resultId)}`, {
      method: 'DELETE',
      headers: { 'X-API-KEY': apiKey.trim() },
      signal: AbortSignal.timeout(10_000),
    });
    return res.status === 204 || res.status === 200 || res.status === 404;
  } catch {
    return false;
  }
}

/**
 * Executes a real AI Virtual Try-On against TryOnCloud (`POST /api/v1/generate`).
 * Enforces STRICT zero-cost protection when `requireFreeOnly` is true:
 *   1. Checks `GET /credits` first.
 *   2. Refuses to call `POST /generate` unless `free_remaining > 0` AND `spends_from === 'free_allowance'`.
 *   3. Rejects mock responses (`X-Mock: 1`) so they are never shown as real AI output.
 */
export async function runTryOnCloudVton(
  req: UnifiedTryOnRequest,
  opts: {
    apiKey: string;
    baseUrl?: string;
    requireFreeOnly: boolean;
  }
): Promise<UnifiedTryOnResult> {
  const started = Date.now();
  const valid = validateTryOnCloudBaseUrl(opts.baseUrl);
  if (!valid.ok) {
    return {
      ok: false,
      provider: 'tryoncloud',
      durationMs: Date.now() - started,
      errorCode: 'INVALID_BASE_URL',
      error: valid.error,
      chargeRefundedOrNone: true,
    };
  }
  const apiKey = opts.apiKey.trim();
  if (!apiKey) {
    return {
      ok: false,
      provider: 'tryoncloud',
      durationMs: Date.now() - started,
      errorCode: 'NO_KEY',
      error: 'مفتاح TryOnCloud API غير مضبوط على السيرفر (VTON_API_KEY).',
      chargeRefundedOrNone: true,
    };
  }

  const personParsed = dataUrlToBuffer(req.personImageDataUrl);
  const garmentParsed = dataUrlToBuffer(req.garmentImageDataUrl);
  if (!personParsed || !garmentParsed) {
    return {
      ok: false,
      provider: 'tryoncloud',
      durationMs: Date.now() - started,
      errorCode: 'INVALID_INPUT',
      error: 'صورة الشخص أو صورة البدلة غير صالحة.',
      chargeRefundedOrNone: true,
    };
  }

  // Mandatory zero-cost guard in demo mode: refuse any call that could consume paid credits!
  if (opts.requireFreeOnly) {
    const credits = await fetchTryOnCloudCredits(apiKey, valid.url);
    if (!credits.ok) {
      return {
        ok: false,
        provider: 'tryoncloud',
        durationMs: Date.now() - started,
        errorCode: credits.errorCode || 'CREDITS_CHECK_FAILED',
        error: credits.error || 'تعذر التحقق من الرصيد المجاني — تم إيقاف الطلب احترازياً لمنع أي تكلفة.',
        chargeRefundedOrNone: true,
      };
    }
    if (credits.freeRemaining <= 0 || credits.spendsFrom !== 'free_allowance') {
      return {
        ok: false,
        provider: 'tryoncloud',
        durationMs: Date.now() - started,
        errorCode: 'PAID_CALL_BLOCKED',
        quotaExceeded: true,
        chargeRefundedOrNone: true,
        error:
          credits.freeRemaining <= 0
            ? 'انتهت الحصة المجانية في حساب TryOnCloud (10 تجارب). تم الإيقاف الآمن لمنع أي رسوم.'
            : 'الحساب مضبوط على الرصيد المدفوع حالياً — تم منع الاستدعاء تلقائياً لأن وضع التجربة المجانية فقط مفعّل.',
      };
    }
  }

  try {
    const form = new FormData();
    form.append('person_image', new Blob([new Uint8Array(personParsed.buf)], { type: personParsed.mime }), `person.${personParsed.ext}`);
    form.append('garment_image', new Blob([new Uint8Array(garmentParsed.buf)], { type: garmentParsed.mime }), `garment.${garmentParsed.ext}`);
    if (req.customerId) {
      form.append('customer_id', req.customerId.slice(0, 64));
    }

    const headers: Record<string, string> = {
      'X-API-KEY': apiKey,
      'Idempotency-Key': (req.idempotencyKey || crypto.randomUUID()).replace(/[^\x21-\x7e]/g, '').slice(0, 128),
    };

    const res = await fetch(`${valid.url}/generate`, {
      method: 'POST',
      headers,
      body: form,
      signal: AbortSignal.timeout(120_000),
    });

    const retryAfterRaw = res.headers.get('retry-after');
    const retryAfterSec = retryAfterRaw ? Math.max(1, Number.parseInt(retryAfterRaw, 10) || 15) : undefined;

    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
      const code = errJson.code || `HTTP_${res.status}`;
      const isQuota = res.status === 402 || ['NO_CREDITS', 'QUOTA_EXCEEDED', 'FREE_TRIAL_USED', 'KEY_LIMIT_REACHED'].includes(code);
      const isRate = res.status === 429 || code === 'RATE_LIMITED';
      const isModeration = res.status === 422 || code === 'CONTENT_FILTERED';
      const arMsg = isQuota
        ? 'انتهت الحصة المجانية في TryOnCloud. تم الإيقاف الآمن دون أي رسوم إضافية.'
        : isRate
          ? `عدد الطلبات مرتفع حالياً. يرجى المحاولة بعد ${retryAfterSec || 15} ثانية.`
          : isModeration
            ? 'لم تقبل الخدمة الصورة لأسباب تتعلق بالسلامة، ولم يتم خصم أي محاولة.'
            : res.status === 401
              ? 'مفتاح TryOnCloud API غير صحيح أو منتهي الصلاحية.'
              : res.status === 413
                ? 'حجم الصورة يتجاوز الحد المسموح (15 ميجا).'
                : res.status === 409
                  ? 'هناك طلب مطابق قيد التنفيذ حالياً. يرجى الانتظار.'
                  : sanitizeEngineErrorText(errJson.error || 'تعذر إتمام التوليد على TryOnCloud وتم استرداد المحاولة تلقائياً.');
      return {
        ok: false,
        provider: 'tryoncloud',
        durationMs: Date.now() - started,
        errorCode: code,
        quotaExceeded: isQuota || isRate,
        retryAfterSec,
        chargeRefundedOrNone: true,
        error: arMsg,
      };
    }

    // Never pass a mock response off as a real AI try-on!
    if (res.headers.get('x-mock') === '1') {
      return {
        ok: false,
        provider: 'tryoncloud',
        durationMs: Date.now() - started,
        errorCode: 'OUTPUT_IS_MOCK',
        chargeRefundedOrNone: true,
        error: 'أعاد المزود استجابة اختبارية (Mock) وليست توليداً فعلياً بالذكاء الاصطناعي.',
      };
    }

    const outBuf = Buffer.from(await res.arrayBuffer());
    const outMime = detectImageMimeFromMagicBytes(new Uint8Array(outBuf.buffer, outBuf.byteOffset, outBuf.byteLength));
    if (!outMime) {
      return {
        ok: false,
        provider: 'tryoncloud',
        durationMs: Date.now() - started,
        errorCode: 'INVALID_OUTPUT_IMAGE',
        chargeRefundedOrNone: true,
        error: 'البيانات الناتجة من TryOnCloud ليست صورة صالحة.',
      };
    }

    const outDataUrl = `data:${outMime};base64,${outBuf.toString('base64')}`;
    const check = validateBase64ImageWithMagic(outDataUrl, 12, ['image/jpeg', 'image/png', 'image/webp']);
    if (!check.ok) {
      return {
        ok: false,
        provider: 'tryoncloud',
        durationMs: Date.now() - started,
        errorCode: 'INVALID_OUTPUT_SIZE',
        chargeRefundedOrNone: true,
        error: 'الصورة الناتجة لم تجتز فحص السلامة.',
      };
    }

    const outHash = sha256Short(outDataUrl);
    if (outHash === sha256Short(req.personImageDataUrl) || outHash === sha256Short(req.garmentImageDataUrl)) {
      return {
        ok: false,
        provider: 'tryoncloud',
        durationMs: Date.now() - started,
        errorCode: 'OUTPUT_NOT_GENERATED',
        chargeRefundedOrNone: true,
        error: 'لم يتم إنشاء صورة جديدة فعلية؛ تم إيقاف العرض لحماية المصداقية.',
      };
    }

    const creditWasFreeHeader = res.headers.get('x-credit-was-free');
    const externalResultId = res.headers.get('x-result-id') || undefined;

    return {
      ok: true,
      provider: 'tryoncloud',
      outputImage: outDataUrl,
      externalResultId,
      creditWasFree: creditWasFreeHeader ? creditWasFreeHeader === 'true' || creditWasFreeHeader === '1' : undefined,
      durationMs: Date.now() - started,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    return {
      ok: false,
      provider: 'tryoncloud',
      durationMs: Date.now() - started,
      errorCode: isTimeout ? 'TIMEOUT' : 'UNREACHABLE',
      chargeRefundedOrNone: true,
      error: isTimeout
        ? 'استغرقت المعالجة أكثر من 120 ثانية. يرجى المحاولة مجدداً.'
        : 'تعذر الاتصال بخادم TryOnCloud حالياً.',
    };
  }
}

/* =========================================================================
 * TEMPORARY FREE DEMO ADAPTER (yisol/IDM-VTON · Hugging Face ZeroGPU)
 * ========================================================================= */
export async function probeDemoSpaceHealth(): Promise<EngineHealthStatus> {
  try {
    const res = await fetch(`${IDM_VTON_BASE}/config`, { signal: AbortSignal.timeout(6_000) });
    if (res.status === 429) return 'quota_exceeded';
    if (!res.ok) return 'disconnected';
    return 'connected';
  } catch {
    return 'disconnected';
  }
}

export async function runDemoIdmVton(req: UnifiedTryOnRequest): Promise<UnifiedTryOnResult> {
  const started = Date.now();
  const personParsed = dataUrlToBuffer(req.personImageDataUrl);
  const garmentParsed = dataUrlToBuffer(req.garmentImageDataUrl);
  if (!personParsed || !garmentParsed) {
    return {
      ok: false,
      provider: 'demo-idm-vton',
      durationMs: Date.now() - started,
      errorCode: 'INVALID_INPUT',
      chargeRefundedOrNone: true,
      error: 'Invalid person or garment image payload.',
    };
  }

  async function uploadToGradio(buf: Buffer, mime: string, name: string) {
    const form = new FormData();
    form.append('files', new Blob([new Uint8Array(buf)], { type: mime }), name);
    const upRes = await fetch(`${IDM_VTON_BASE}/upload`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(25_000),
    });
    if (upRes.status === 429) {
      throw new Error('QUOTA_EXCEEDED:Demo ZeroGPU queue limit reached.');
    }
    if (!upRes.ok) {
      throw new Error(`UPLOAD_FAILED:HTTP_${upRes.status}`);
    }
    const arr = (await upRes.json()) as string[];
    if (!Array.isArray(arr) || !arr[0] || typeof arr[0] !== 'string') {
      throw new Error('UPLOAD_FAILED:Invalid response');
    }
    const remotePath = arr[0];
    return {
      path: remotePath,
      url: `${IDM_VTON_BASE}/file=${remotePath}`,
      orig_name: name,
      size: buf.length,
      mime_type: mime,
      is_stream: false,
      meta: { _type: 'gradio.FileData' },
    };
  }

  try {
    const personFile = await uploadToGradio(personParsed.buf, personParsed.mime, `person.${personParsed.ext}`);
    const garmentFile = await uploadToGradio(garmentParsed.buf, garmentParsed.mime, `garment.${garmentParsed.ext}`);

    const safeDesc = (req.garmentDescription || 'luxury tailored mens suit jacket')
      .replace(/[^\p{L}\p{N}\s,.-]/gu, ' ')
      .trim()
      .slice(0, 140) || 'luxury tailored mens suit jacket';

    const callRes = await fetch(`${IDM_VTON_BASE}/call/tryon`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [
          { background: personFile, layers: [], composite: null },
          garmentFile,
          safeDesc,
          true,
          true,
          30,
          42,
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });

    if (callRes.status === 429) {
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: 'QUOTA_EXCEEDED',
        quotaExceeded: true,
        chargeRefundedOrNone: true,
        error: 'تم الوصول مؤقتًا إلى حد الاستخدام المجاني لمحرك العرض (ZeroGPU). حاول مرة أخرى بعد دقائق.',
      };
    }
    if (!callRes.ok) {
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: `CALL_HTTP_${callRes.status}`,
        chargeRefundedOrNone: true,
        error: 'محرك العرض المؤقت غير متاح حاليًا. حاول مجددًا خلال لحظات.',
      };
    }

    const callJson = (await callRes.json().catch(() => ({}))) as { event_id?: string };
    if (!callJson.event_id) {
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: 'NO_EVENT_ID',
        chargeRefundedOrNone: true,
        error: 'تعذر بدء مهمة التوليد على محرك العرض المؤقت.',
      };
    }

    const sseRes = await fetch(`${IDM_VTON_BASE}/call/tryon/${encodeURIComponent(callJson.event_id)}`, {
      signal: AbortSignal.timeout(110_000),
    });
    if (!sseRes.ok) {
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: `SSE_HTTP_${sseRes.status}`,
        chargeRefundedOrNone: true,
        error: 'انقطع الاتصال بمحرك العرض أثناء توليد الصورة.',
      };
    }
    const sseText = await sseRes.text();

    if (sseText.includes('event: error')) {
      const quotaHit = /quota|exceeded|limit|ZeroGPU/i.test(sseText);
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: quotaHit ? 'QUOTA_EXCEEDED' : 'ENGINE_ERROR',
        quotaExceeded: quotaHit,
        chargeRefundedOrNone: true,
        error: quotaHit
          ? 'انتهت الحصة المجانية المؤقتة على ZeroGPU. يرجى المحاولة بعد قليل أو تفعيل TryOnCloud المجاني.'
          : 'تعذر إتمام التوليد بهذه الصورة. تأكد أن الصورة واضحة وبها شخص واحد في إضاءة جيدة ثم أعد المحاولة.',
      };
    }

    const completeMatch = /event:\s*complete\s*\r?\ndata:\s*(\[[\s\S]*?\])(?:\r?\n|$)/.exec(sseText);
    if (!completeMatch) {
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: 'NO_OUTPUT',
        chargeRefundedOrNone: true,
        error: 'لم يُرجع محرك العرض صورة ناتجة. حاول مجددًا بصورة أخرى.',
      };
    }

    const outputArr = JSON.parse(completeMatch[1]) as Array<{ url?: string; path?: string }>;
    const first = outputArr?.[0];
    const outputUrl =
      first?.url && first.url.startsWith(`${IDM_VTON_BASE}/file=`)
        ? first.url
        : first?.path
          ? `${IDM_VTON_BASE}/file=${first.path}`
          : '';
    if (!outputUrl) {
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: 'INVALID_OUTPUT_URL',
        chargeRefundedOrNone: true,
        error: 'رابط الصورة الناتجة من محرك العرض غير صالح.',
      };
    }

    const imgRes = await fetch(outputUrl, { signal: AbortSignal.timeout(25_000) });
    if (!imgRes.ok) {
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: 'OUTPUT_FETCH_FAILED',
        chargeRefundedOrNone: true,
        error: 'تعذر استرجاع الصورة الناتجة من محرك العرض.',
      };
    }
    const outBuf = Buffer.from(await imgRes.arrayBuffer());
    const outMime = detectImageMimeFromMagicBytes(new Uint8Array(outBuf.buffer, outBuf.byteOffset, outBuf.byteLength));
    if (!outMime) {
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: 'INVALID_OUTPUT_IMAGE',
        chargeRefundedOrNone: true,
        error: 'البيانات الناتجة ليست صورة صالحة.',
      };
    }

    const outDataUrl = `data:${outMime};base64,${outBuf.toString('base64')}`;
    const check = validateBase64ImageWithMagic(outDataUrl, 12, ['image/jpeg', 'image/png', 'image/webp']);
    if (!check.ok) {
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: 'INVALID_OUTPUT_SIZE',
        chargeRefundedOrNone: true,
        error: 'الصورة الناتجة لم تجتز فحص السلامة.',
      };
    }

    const outHash = sha256Short(outDataUrl);
    if (outHash === sha256Short(req.personImageDataUrl) || outHash === sha256Short(req.garmentImageDataUrl)) {
      return {
        ok: false,
        provider: 'demo-idm-vton',
        durationMs: Date.now() - started,
        errorCode: 'OUTPUT_NOT_GENERATED',
        chargeRefundedOrNone: true,
        error: 'لم يتم إنشاء صورة جديدة فعلية؛ تم إيقاف العرض لحماية المصداقية.',
      };
    }

    return {
      ok: true,
      provider: 'demo-idm-vton',
      outputImage: outDataUrl,
      creditWasFree: true,
      durationMs: Date.now() - started,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    const rawMsg = err instanceof Error ? err.message : '';
    const isQuota = rawMsg.startsWith('QUOTA_EXCEEDED');
    return {
      ok: false,
      provider: 'demo-idm-vton',
      durationMs: Date.now() - started,
      errorCode: isQuota ? 'QUOTA_EXCEEDED' : isTimeout ? 'TIMEOUT' : 'UNREACHABLE',
      quotaExceeded: isQuota,
      chargeRefundedOrNone: true,
      error: isQuota
        ? 'تم الوصول مؤقتًا إلى حد الاستخدام المجاني لمحرك العرض (ZeroGPU). حاول مرة أخرى بعد دقائق.'
        : isTimeout
          ? 'استغرقت عملية التوليد وقتًا أطول من المعتاد بسبب طابور ZeroGPU المجاني. حاول مجددًا.'
          : sanitizeEngineErrorText('تعذر الاتصال بمحرك العرض المؤقت حاليًا.'),
    };
  }
}

export async function runSelfHostedVton(
  req: UnifiedTryOnRequest,
  baseUrl: string,
  token: string
): Promise<UnifiedTryOnResult> {
  const started = Date.now();
  try {
    const upstream = await fetch(`${baseUrl}/v1/tryon`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personImage: req.personImageDataUrl,
        garmentImage: req.garmentImageDataUrl,
        category: req.category,
        garmentPhotoType: req.garmentPhotoType,
      }),
      signal: AbortSignal.timeout(120_000),
    });
    const body = (await upstream.json().catch(() => ({}))) as {
      outputImage?: string;
      detail?: string;
    };
    if (!upstream.ok || !body.outputImage) {
      return {
        ok: false,
        provider: 'selfhost-fashn-v15',
        durationMs: Date.now() - started,
        errorCode: `SELFHOST_HTTP_${upstream.status}`,
        chargeRefundedOrNone: true,
        error: sanitizeEngineErrorText(body.detail || 'تعذر توليد الصورة على سيرفر المحل المحلي.'),
      };
    }
    const valid = validateBase64ImageWithMagic(body.outputImage, 12, ['image/jpeg', 'image/png', 'image/webp']);
    if (!valid.ok) {
      return {
        ok: false,
        provider: 'selfhost-fashn-v15',
        durationMs: Date.now() - started,
        errorCode: 'INVALID_OUTPUT',
        chargeRefundedOrNone: true,
        error: 'الصورة الناتجة من السيرفر المحلي غير صالحة.',
      };
    }
    return {
      ok: true,
      provider: 'selfhost-fashn-v15',
      outputImage: body.outputImage,
      creditWasFree: true,
      durationMs: Date.now() - started,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    return {
      ok: false,
      provider: 'selfhost-fashn-v15',
      durationMs: Date.now() - started,
      errorCode: isTimeout ? 'TIMEOUT' : 'UNREACHABLE',
      chargeRefundedOrNone: true,
      error: isTimeout
        ? 'انتهت مهلة التوليد على السيرفر المحلي.'
        : 'تعذر الوصول إلى سيرفر GPU المحلي.',
    };
  }
}

export async function runFashnCloudVton(
  req: UnifiedTryOnRequest,
  apiKey: string
): Promise<UnifiedTryOnResult> {
  const started = Date.now();
  try {
    const runRes = await fetch(`${FASHN_API_BASE}/run`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model_name: 'tryon-v1.6',
        inputs: {
          model_image: req.personImageDataUrl,
          garment_image: req.garmentImageDataUrl,
          category: req.category,
          mode: 'balanced',
          return_base64: true,
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const runJson = (await runRes.json().catch(() => ({}))) as { id?: string; error?: string };
    if (!runRes.ok || !runJson.id) {
      return {
        ok: false,
        provider: 'fashn-cloud',
        durationMs: Date.now() - started,
        errorCode: `FASHN_HTTP_${runRes.status}`,
        quotaExceeded: runRes.status === 402 || runRes.status === 429,
        chargeRefundedOrNone: true,
        error: sanitizeEngineErrorText(runJson.error || 'تعذر بدء الطلب على FASHN AI.'),
      };
    }

    for (let i = 0; i < 40; i += 1) {
      await new Promise((r) => setTimeout(r, 2500));
      const stRes = await fetch(`${FASHN_API_BASE}/status/${encodeURIComponent(runJson.id)}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!stRes.ok) continue;
      const st = (await stRes.json().catch(() => ({}))) as {
        status?: string;
        output?: string[];
        error?: { message?: string } | string;
      };
      if (st.status === 'completed' && st.output?.[0]) {
        return {
          ok: true,
          provider: 'fashn-cloud',
          outputImage: st.output[0],
          creditWasFree: false,
          durationMs: Date.now() - started,
        };
      }
      if (st.status === 'failed' || st.status === 'cancelled') {
        const msg = typeof st.error === 'string' ? st.error : st.error?.message || 'فشل التوليد على FASHN AI.';
        return {
          ok: false,
          provider: 'fashn-cloud',
          durationMs: Date.now() - started,
          errorCode: 'FASHN_FAILED',
          error: sanitizeEngineErrorText(msg),
        };
      }
    }
    return {
      ok: false,
      provider: 'fashn-cloud',
      durationMs: Date.now() - started,
      errorCode: 'TIMEOUT',
      error: 'انتهت مهلة انتظار نتيجة FASHN AI.',
    };
  } catch {
    return {
      ok: false,
      provider: 'fashn-cloud',
      durationMs: Date.now() - started,
      errorCode: 'UNREACHABLE',
      chargeRefundedOrNone: true,
      error: 'تعذر الاتصال بخدمة FASHN AI.',
    };
  }
}
