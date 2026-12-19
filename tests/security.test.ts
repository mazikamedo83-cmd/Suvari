import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import {
  SEED_PRIVATE_PRODUCTS,
  SEED_PUBLIC_PRODUCTS,
} from '../src/data/seedCatalog.ts';
import {
  calculateAuthoritativeOrder,
  canModifyAdminAccount,
  constantTimeEqualHex,
  createTrackingRateLimiter,
  hasPrivateProductFields,
  hashTrackingVerification,
  isOrderStatusTransitionAllowed,
  isSafeAssetUrl,
  isSafeExternalUrl,
  isSafeStoragePath,
  sanitizePublicStatusHistory,
  sanitizePublicTracking,
  sanitizeStorageFileName,
  validateMediaFileInput,
  validatePromotionForOrder,
} from '../src/lib/securityValidation.ts';
import { Product, ProductPrivate, Promotion, ShippingZone } from '../src/types/index.ts';

const activeZone: ShippingZone = {
  id: 'CAI',
  code: 'CAI',
  nameAr: 'القاهرة',
  nameEn: 'Cairo',
  feeEgp: 75,
  etaAr: '1-2 يوم عمل',
  etaEn: '1-2 business days',
  active: true,
  sortOrder: 1,
};

const samplePublicProduct: Product = {
  id: 'obsidian-full-canvas-suit',
  ...SEED_PUBLIC_PRODUCTS[0],
};

const samplePrivateProduct: ProductPrivate = {
  id: 'obsidian-full-canvas-suit',
  ...SEED_PRIVATE_PRODUCTS['obsidian-full-canvas-suit'],
};

const productsById = new Map<string, Product>([[samplePublicProduct.id, samplePublicProduct]]);
const privateById = new Map<string, ProductPrivate>([[samplePrivateProduct.id, samplePrivateProduct]]);

describe('1. Product Cost Privacy & Schema Separation', () => {
  it('ensures no SEED_PUBLIC_PRODUCTS expose costPrice, stockQuantity, soldCount, margins, notes, or variant stock', () => {
    for (const product of SEED_PUBLIC_PRODUCTS) {
      const leaks = hasPrivateProductFields(product as unknown as Record<string, unknown>);
      assert.deepEqual(leaks, [], `Public product ${product.sku} leaked private fields: ${leaks.join(', ')}`);
    }
  });

  it('detects private fields when accidentally injected into public product payload', () => {
    const poisoned = {
      ...samplePublicProduct,
      costPrice: 540,
      stockQuantity: 42,
      internalNotes: 'supplier margin 58%',
      variants: [{ ...samplePublicProduct.variants[0], stock: 12 }],
    } as unknown as Record<string, unknown>;
    const leaks = hasPrivateProductFields(poisoned);
    assert.ok(leaks.includes('costPrice'));
    assert.ok(leaks.includes('stockQuantity'));
    assert.ok(leaks.includes('internalNotes'));
    assert.ok(leaks.includes('variants[].stock'));
  });

  it('keeps matching private cost and stock records in SEED_PRIVATE_PRODUCTS', () => {
    for (const product of SEED_PUBLIC_PRODUCTS) {
      const priv = SEED_PRIVATE_PRODUCTS[product.slug];
      assert.ok(priv, `Missing private record for ${product.slug}`);
      assert.ok(priv.costPrice >= 0);
      assert.ok(priv.stockQuantity >= 0);
      assert.equal(priv.sku, product.sku);
    }
  });
});

describe('2. Authoritative Order Pricing, Promo, Variant & Oversell Validation', () => {
  it('computes authoritative subtotal, discount, shipping, and total ignoring any tampered client prices', () => {
    const promo: Promotion = {
      id: 'SUVARI10',
      code: 'SUVARI10',
      titleAr: 'خصم 10%',
      titleEn: '10% Off',
      type: 'percentage',
      value: 10,
      minOrderEgp: 1000,
      startsAt: '2026-01-01',
      endsAt: '2027-12-31',
      active: true,
    };
    const res = calculateAuthoritativeOrder({
      lines: [{ productId: samplePublicProduct.id, variantId: 'v-obs-50', quantity: 2 }],
      productsById,
      privateById,
      shippingZone: activeZone,
      promotion: promo,
      couponCode: 'SUVARI10',
      freeShippingThresholdEgp: 5000,
      todayIsoDate: '2026-12-18',
    });
    assert.equal(res.ok, true);
    assert.equal(res.subtotalEgp, 25800);
    assert.equal(res.discountEgp, 2580);
    assert.equal(res.shippingFeeEgp, 0);
    assert.equal(res.totalEgp, 23220);
    assert.equal(res.costTotalEgp, 13600);
  });

  it('rejects expired promotions, inactive promotions, and orders below minimum subtotal', () => {
    const expired: Promotion = {
      id: 'OLD',
      code: 'OLD',
      titleAr: 'منتهي',
      titleEn: 'Expired',
      type: 'fixed',
      value: 500,
      minOrderEgp: 500,
      startsAt: '2024-01-01',
      endsAt: '2025-01-01',
      active: true,
    };
    assert.equal(validatePromotionForOrder(expired, 2000, '2026-12-18').valid, false);
    assert.equal(validatePromotionForOrder({ ...expired, endsAt: '2027-12-31', active: false }, 2000, '2026-12-18').valid, false);
    assert.equal(validatePromotionForOrder({ ...expired, endsAt: '2027-12-31', minOrderEgp: 5000 }, 2000, '2026-12-18').valid, false);
  });

  it('clamps percentage discount at 100% and never produces negative totals', () => {
    const hugePromo: Promotion = {
      id: 'FREE',
      code: 'FREE',
      titleAr: 'مبالغ',
      titleEn: 'Extreme',
      type: 'percentage',
      value: 250,
      minOrderEgp: 0,
      active: true,
    };
    const res = validatePromotionForOrder(hugePromo, 1290, '2026-12-18');
    assert.equal(res.discountEgp, 1290);
  });

  it('rejects overselling beyond variant stock, negative/zero/excessive quantities, unknown variants, and inactive zones', () => {
    const oversell = calculateAuthoritativeOrder({
      lines: [{ productId: samplePublicProduct.id, variantId: 'v-obs-48', quantity: 13 }],
      productsById,
      privateById,
      shippingZone: activeZone,
      freeShippingThresholdEgp: 5000,
    });
    assert.equal(oversell.ok, false);

    const badQty = calculateAuthoritativeOrder({
      lines: [{ productId: samplePublicProduct.id, variantId: 'v-obs-48', quantity: -2 }],
      productsById,
      privateById,
      shippingZone: activeZone,
      freeShippingThresholdEgp: 5000,
    });
    assert.equal(badQty.ok, false);

    const unknownVariant = calculateAuthoritativeOrder({
      lines: [{ productId: samplePublicProduct.id, variantId: 'v-fake', quantity: 1 }],
      productsById,
      privateById,
      shippingZone: activeZone,
      freeShippingThresholdEgp: 5000,
    });
    assert.equal(unknownVariant.ok, false);

    const inactiveZone = calculateAuthoritativeOrder({
      lines: [{ productId: samplePublicProduct.id, variantId: 'v-obs-48', quantity: 1 }],
      productsById,
      privateById,
      shippingZone: { ...activeZone, active: false },
      freeShippingThresholdEgp: 5000,
    });
    assert.equal(inactiveZone.ok, false);
  });
});

describe('3. Order Tracking Privacy, Hash Verification & Rate Limiting', () => {
  it('verifies orderNumber + phoneLast4 via SHA-256 hash and constant-time comparison', async () => {
    const stored = await hashTrackingVerification('SUV-123456AB', '7890');
    const valid = await hashTrackingVerification('suv-123456ab', '7890');
    const wrong = await hashTrackingVerification('SUV-123456AB', '7891');
    assert.match(stored, /^[a-f0-9]{64}$/);
    assert.equal(constantTimeEqualHex(stored, valid), true);
    assert.equal(constantTimeEqualHex(stored, wrong), false);
  });

  it('strips all PII, totals, costs, phoneLast4, and admin actor emails from public tracking projections', () => {
    const sanitized = sanitizePublicTracking({
      orderNumber: 'SUV-123456AB',
      phoneLast4: '7890',
      customerName: 'Ahmed Mohamed',
      customerInitials: 'Ahmed M.',
      customerPhone: '01012347890',
      customerEmail: 'ahmed@example.com',
      address: '12 Zamalek St',
      totalEgp: 1365,
      costTotalEgp: 540,
      governorateNameAr: 'القاهرة',
      governorateNameEn: 'Cairo',
      status: 'confirmed',
      itemCount: 1,
      statusHistory: [
        {
          status: 'confirmed',
          noteAr: 'تم التأكيد',
          noteEn: 'Confirmed',
          actor: 'medomazika388@gmail.com',
          at: '2026-12-18T10:00:00.000Z',
        },
      ],
    });
    const keys = Object.keys(sanitized);
    assert.ok(!keys.includes('phoneLast4'));
    assert.ok(!keys.includes('customerName'));
    assert.ok(!keys.includes('customerInitials'));
    assert.ok(!keys.includes('customerPhone'));
    assert.ok(!keys.includes('customerEmail'));
    assert.ok(!keys.includes('address'));
    assert.ok(!keys.includes('totalEgp'));
    assert.ok(!keys.includes('costTotalEgp'));
    assert.ok(!('actor' in sanitized.statusHistory[0]));
  });

  it('strips actor field in sanitizePublicStatusHistory', () => {
    const history = sanitizePublicStatusHistory([
      {
        status: 'shipped',
        noteAr: 'تم الشحن',
        noteEn: 'Shipped',
        at: '2026-12-18T10:00:00.000Z',
        // @ts-expect-error verifying runtime strip
        actor: 'admin@suvari.com',
      },
    ]);
    assert.deepEqual(Object.keys(history[0]).sort(), ['at', 'noteAr', 'noteEn', 'status']);
  });

  it('rate limits repeated failed order tracking guesses and resets after window', () => {
    const limiter = createTrackingRateLimiter(5, 60_000);
    limiter.resetAll();
    for (let i = 0; i < 5; i += 1) {
      assert.equal(limiter.check('SUV-999999AA', 1000).allowed, true);
      limiter.recordFailure('SUV-999999AA', 1000);
    }
    const blocked = limiter.check('SUV-999999AA', 2000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec > 0);
    assert.equal(limiter.check('SUV-999999AA', 62_000).allowed, true);
  });
});

describe('4. Media Upload, URL Sanitization & Path Traversal Protections', () => {
  it('allows only JPEG, PNG, WebP under 5MB in allowlisted slots', () => {
    assert.equal(validateMediaFileInput({ name: 'belt.webp', type: 'image/webp', size: 250_000, slot: 'product' }).ok, true);
    assert.equal(validateMediaFileInput({ name: 'evil.svg', type: 'image/svg+xml', size: 1000, slot: 'product' }).ok, false);
    assert.equal(validateMediaFileInput({ name: 'shell.php.jpg', type: 'text/php', size: 1000, slot: 'product' }).ok, false);
    assert.equal(validateMediaFileInput({ name: 'huge.png', type: 'image/png', size: 6 * 1024 * 1024, slot: 'hero' }).ok, false);
    assert.equal(validateMediaFileInput({ name: 'belt.jpg', type: 'image/jpeg', size: 1000, slot: 'users' }).ok, false);
  });

  it('sanitizes filenames and rejects path traversal / unsafe URLs', () => {
    const safe = sanitizeStorageFileName('../../etc/passwd.png');
    assert.equal(safe.includes('..'), false);
    assert.equal(safe.includes('/'), false);
    assert.equal(isSafeStoragePath('suvari-media/product/12345-belt.webp'), true);
    assert.equal(isSafeStoragePath('suvari-media/product/../../secret.jpg'), false);
    assert.equal(isSafeStoragePath('suvari-media/product/xss.svg'), false);
    assert.equal(isSafeAssetUrl('javascript:alert(1)'), false);
    assert.equal(isSafeAssetUrl('data:image/svg+xml,<svg/>'), false);
    assert.equal(isSafeAssetUrl('http://insecure.example/a.jpg'), false);
    assert.equal(isSafeAssetUrl('https://user:pass@example.com/a.jpg'), false);
    assert.equal(isSafeAssetUrl('https://firebasestorage.googleapis.com/v0/b/x/o/a.webp'), true);
    assert.equal(isSafeExternalUrl('https://instagram.com/suvari'), true);
    assert.equal(isSafeExternalUrl('javascript:void(0)'), false);
  });
});

describe('5. RBAC, Terminal Order State Lock & Rules Static Audit', () => {
  it('blocks non-super-admins from managing admins or modifying the owner account', () => {
    assert.equal(
      canModifyAdminAccount({
        actorIsSuperAdmin: false,
        actorEmail: 'staff@example.com',
        targetEmail: 'new@example.com',
        targetActive: true,
        nextRole: 'super_admin',
      }),
      false
    );
    assert.equal(
      canModifyAdminAccount({
        actorIsSuperAdmin: true,
        actorEmail: 'other-super@example.com',
        targetEmail: 'medomazika388@gmail.com',
        targetActive: false,
        nextRole: 'staff',
      }),
      false
    );
    assert.equal(
      canModifyAdminAccount({
        actorIsSuperAdmin: true,
        actorEmail: 'medomazika388@gmail.com',
        targetEmail: 'medomazika388@gmail.com',
        targetActive: false,
        nextRole: 'super_admin',
      }),
      false
    );
  });

  it('locks delivered and cancelled orders for non-super-admins', () => {
    assert.equal(isOrderStatusTransitionAllowed('delivered', 'pending', false), false);
    assert.equal(isOrderStatusTransitionAllowed('cancelled', 'confirmed', false), false);
    assert.equal(isOrderStatusTransitionAllowed('delivered', 'cancelled', true), true);
    assert.equal(isOrderStatusTransitionAllowed('pending', 'confirmed', false), true);
  });

  it('verifies firestore.rules and storage.rules contain critical security clauses', () => {
    const fsRules = fs.readFileSync('firestore.rules', 'utf8');
    const stRules = fs.readFileSync('storage.rules', 'utf8');

    // Default deny
    assert.match(fsRules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
    assert.match(stRules, /match \/\{allPaths=\*\*\}\s*\{\s*allow read, write: if false;/);

    // Public products forbid cost/stock fields & productPrivate is admin-only
    assert.match(fsRules, /match \/productPrivate\/\{productId\}[\s\S]*allow get, list: if isAdmin\(\);/);
    assert.match(fsRules, /function isValidPublicProduct[\s\S]*hasOnly\(/);
    assert.doesNotMatch(fsRules.split('function isValidProductPrivate')[0], /function isValidPublicProduct[\s\S]*costPrice/);

    // Orders forbid client costTotalEgp and validate total arithmetic
    assert.match(fsRules, /data\.totalEgp == data\.subtotalEgp - data\.discountEgp \+ data\.shippingFeeEgp/);
    assert.match(fsRules, /!\( 'costTotalEgp' in incoming\(\) \)/);
    assert.match(fsRules, /incoming\(\)\.statusHistory\[0\]\.actor == 'customer'/);

    // Order tracking hides phoneLast4 and forbids list & actor email
    assert.match(fsRules, /match \/orderTracking\/\{orderNumber\}[\s\S]*allow list: if false;/);
    assert.match(fsRules, /verificationHash\.matches\('\^\[a-f0-9\]\{64\}\$'\)/);

    // Audit logs enforce verified actorEmail and append-only immutability
    assert.match(fsRules, /data\.actorEmail == request\.auth\.token\.email/);
    assert.match(fsRules, /match \/auditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);

    // Storage restricts content type, size, and path
    assert.match(stRules, /5 \* 1024 \* 1024/);
    assert.match(stRules, /image\/\(jpeg\|png\|webp\)/);
  });
});
