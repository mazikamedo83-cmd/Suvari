import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustInventory,
  applyOrderRewardProgress,
  buildWhatsAppUrl,
  CommerceState,
  DEFAULT_REWARD_CONFIG,
  ensureInventorySeeded,
  evaluateCouponRules,
  getVariantAvailability,
  INITIAL_OCCASIONS,
  INITIAL_SIZE_CHARTS,
  INITIAL_WAREHOUSES,
  recommendSizeFromChart,
} from '../src/lib/suvariCommerceStore.ts';
import { CartItem, PlatformOrderRecord, Product, Promotion } from '../src/types/index.ts';

function makeProduct(): Product {
  return {
    id: 'p-suit-1',
    sku: 'SUV-100',
    slug: 'royal-black-suit',
    categorySlug: 'bespoke-suits',
    nameAr: 'بدلة رويال بلاك',
    nameEn: 'Royal Black Suit',
    sellingPrice: 12000,
    available: true,
    status: 'active',
    featured: true,
    images: ['/src/assets/images/suit-cuff-model.jpg'],
    occasionSlugs: ['wedding-suits'],
    variants: [
      { id: 'v-blk-50', colorNameAr: 'أسود', colorNameEn: 'Black', colorHex: '#111111', size: '50', skuSuffix: 'BLK-50', available: true, stockQty: 3 },
      { id: 'v-blk-52', colorNameAr: 'أسود', colorNameEn: 'Black', colorHex: '#111111', size: '52', skuSuffix: 'BLK-52', available: true, stockQty: 2 },
    ],
  };
}

function makeState(): CommerceState {
  return {
    occasions: INITIAL_OCCASIONS.map((o) => ({ ...o, productIds: o.slug === 'wedding-suits' ? ['p-suit-1'] : [] })),
    warehouses: INITIAL_WAREHOUSES,
    inventory: {},
    movements: [],
    sizeCharts: INITIAL_SIZE_CHARTS,
    lowStockThreshold: 2,
    rewardConfig: { ...DEFAULT_REWARD_CONFIG },
    rewardProgress: [],
    couponUsage: [],
    deliveries: [],
    orders: [],
    auditLogs: [],
    updatedAt: Date.now(),
  };
}

function makeCartItem(qty: number): CartItem {
  return {
    key: 'p-suit-1__v-blk-50',
    productId: 'p-suit-1',
    sku: 'SUV-100-BLK-50',
    nameAr: 'بدلة رويال بلاك',
    nameEn: 'Royal Black Suit',
    variantId: 'v-blk-50',
    variantLabelAr: 'أسود (50)',
    variantLabelEn: 'Black (50)',
    colorHex: '#111111',
    unitPrice: 12000,
    quantity: qty,
    imageUrl: '',
  };
}

test('inventory tracks Available = Physical - Reserved and prevents oversell reserve', () => {
  const prod = makeProduct();
  let state = ensureInventorySeeded(makeState(), [prod]);

  const initial = getVariantAvailability(state, 'p-suit-1', 'v-blk-50');
  assert.deepEqual(initial, { physical: 3, reserved: 0, available: 3 });

  // Attempt to reserve 5 when only 3 exist -> caps at 3 available
  state = adjustInventory(state, {
    productId: 'p-suit-1',
    productName: prod.nameEn,
    variantId: 'v-blk-50',
    size: '50',
    color: 'Black',
    warehouseId: 'wh-main',
    type: 'reserve',
    quantityDelta: 5,
    reason: 'Order test',
    actor: 'test',
  });

  const afterReserve = getVariantAvailability(state, 'p-suit-1', 'v-blk-50');
  assert.deepEqual(afterReserve, { physical: 3, reserved: 3, available: 0 });

  // Release 1
  state = adjustInventory(state, {
    productId: 'p-suit-1',
    productName: prod.nameEn,
    variantId: 'v-blk-50',
    size: '50',
    color: 'Black',
    warehouseId: 'wh-main',
    type: 'release',
    quantityDelta: 1,
    reason: 'Partial cancel',
    actor: 'test',
  });
  assert.deepEqual(getVariantAvailability(state, 'p-suit-1', 'v-blk-50'), { physical: 3, reserved: 2, available: 1 });
  assert.equal(state.movements.length, 2);
});

test('size recommendation reports insufficient_data when measurements are absent', () => {
  const res = recommendSizeFromChart(INITIAL_SIZE_CHARTS[0], {});
  assert.equal(res.status, 'insufficient_data');
  assert.equal(res.confidence, 'low');
});

test('size recommendation matches exact EU size with chest/waist/shoulder measurements', () => {
  const res = recommendSizeFromChart(INITIAL_SIZE_CHARTS[0], {
    heightCm: 178,
    weightKg: 78,
    chestCm: 100,
    waistCm: 86,
    shoulderCm: 46.8,
  });
  assert.equal(res.status, 'recommended');
  assert.equal(res.recommendedSize, '50');
  assert.equal(res.confidence, 'high');
});

test('coupon rules enforce expiry, phone binding, eligibility, max discount, and per-customer limit', () => {
  const prod = makeProduct();
  const state = makeState();
  const cart = [makeCartItem(1)];

  const basePromo: Promotion = {
    id: 'pr1',
    code: 'VIP20',
    titleAr: 'خصم VIP',
    titleEn: 'VIP Discount',
    type: 'percentage',
    value: 20,
    minOrderEgp: 5000,
    maxDiscountEgp: 1500,
    startsAt: '2026-01-01',
    endsAt: '2026-12-31',
    boundCustomerPhone: '01012345678',
    perCustomerLimit: 1,
    eligibleOccasionSlugs: ['wedding-suits'],
    active: true,
  };

  // Expired
  const expired = evaluateCouponRules(basePromo, {
    cartItems: cart,
    products: [prod],
    occasions: state.occasions,
    customerPhone: '01012345678',
    usageHistory: [],
    todayIso: '2027-01-02',
  });
  assert.equal(expired.valid, false);

  // Wrong customer phone
  const wrongPhone = evaluateCouponRules(basePromo, {
    cartItems: cart,
    products: [prod],
    occasions: state.occasions,
    customerPhone: '01199999999',
    usageHistory: [],
    todayIso: '2026-06-15',
  });
  assert.equal(wrongPhone.valid, false);

  // Valid -> capped at maxDiscountEgp 1500 (20% of 12000 = 2400 -> capped at 1500)
  const ok = evaluateCouponRules(basePromo, {
    cartItems: cart,
    products: [prod],
    occasions: state.occasions,
    customerPhone: '01012345678',
    usageHistory: [],
    todayIso: '2026-06-15',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.discountEgp, 1500);

  // Single-use enforced
  const reused = evaluateCouponRules(basePromo, {
    cartItems: cart,
    products: [prod],
    occasions: state.occasions,
    customerPhone: '01012345678',
    usageHistory: [{ id: 'u1', code: 'VIP20', orderNumber: 'SUV-1', customerPhone: '01012345678', discountEgp: 1500, at: Date.now() }],
    todayIso: '2026-06-16',
  });
  assert.equal(reused.valid, false);
});

test('SUVARI Rewards accumulates across orders (2 + 3 = 5 -> 1 unique bound coupon), blocks duplicates, reverses on return', () => {
  const prod = makeProduct();
  let state = makeState();

  const order1: PlatformOrderRecord = {
    id: 'o1',
    orderNumber: 'SUV-001',
    customerName: 'Ahmed',
    customerPhone: '01055551111',
    governorateNameAr: 'القاهرة',
    governorateNameEn: 'Cairo',
    address: 'Zamalek',
    status: 'delivered',
    subtotalEgp: 24000,
    discountEgp: 0,
    shippingFeeEgp: 0,
    totalEgp: 24000,
    items: [makeCartItem(2)],
    warehouseId: 'wh-main',
    stockState: 'deducted',
    rewardCounted: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const r1 = applyOrderRewardProgress(state, order1, [prod], 'complete');
  state = r1.nextState;
  assert.equal(r1.issuedPromo, undefined);
  assert.equal(state.rewardProgress[0].qualifyingCount, 2);

  // Duplicate completion of same order should be ignored
  const dup = applyOrderRewardProgress(state, order1, [prod], 'complete');
  state = dup.nextState;
  assert.equal(state.rewardProgress[0].qualifyingCount, 2);

  const order2: PlatformOrderRecord = {
    ...order1,
    id: 'o2',
    orderNumber: 'SUV-002',
    items: [makeCartItem(3)],
  };

  const r2 = applyOrderRewardProgress(state, order2, [prod], 'complete');
  state = r2.nextState;
  assert.equal(state.rewardProgress[0].qualifyingCount, 5);
  assert.ok(r2.issuedPromo);
  assert.equal(r2.issuedPromo?.boundCustomerPhone, '01055551111');
  assert.equal(r2.issuedPromo?.maxTotalRedemptions, 1);
  assert.equal(r2.issuedPromo?.perCustomerLimit, 1);
  assert.equal(state.deliveries.length, 1);

  // Reverse order2 -> count returns to 2
  const rev = applyOrderRewardProgress(state, order2, [prod], 'reverse');
  state = rev.nextState;
  assert.equal(state.rewardProgress[0].qualifyingCount, 2);
});

test('buildWhatsAppUrl normalizes Egyptian mobile numbers and safely encodes Arabic text', () => {
  const url = buildWhatsAppUrl('01012345678', 'مرحباً من SUVARI — كود #1');
  assert.ok(url.startsWith('https://wa.me/201012345678?text='));
  assert.ok(url.includes(encodeURIComponent('مرحباً من SUVARI — كود #1')));
  const fallback = buildWhatsAppUrl('123', 'Hello');
  assert.equal(fallback, 'https://wa.me/?text=Hello');
});
