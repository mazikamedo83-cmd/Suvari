import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildSeedDemoStore,
  computeAuthoritativeDemoOrder,
  isSafeCmsMediaUrl,
  isSafeExternalLinkUrl,
  loadDemoCmsStore,
  resetDemoCmsStore,
  sanitizeHexColor,
  saveDemoCmsStore,
  toAdminDemoPayload,
  toPublicDemoPayload,
} from '../src/lib/demoCmsStore.ts';

test('isSafeCmsMediaUrl allows safe assets and blocks dangerous protocols/SVG', () => {
  assert.equal(isSafeCmsMediaUrl(''), true);
  assert.equal(isSafeCmsMediaUrl('https://cdn.example.com/suit.jpg'), true);
  assert.equal(isSafeCmsMediaUrl('/src/assets/images/hero-suit.jpg'), true);
  assert.equal(isSafeCmsMediaUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeCmsMediaUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
  assert.equal(isSafeCmsMediaUrl('data:image/webp;base64,UklGR'), true);

  assert.equal(isSafeCmsMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeCmsMediaUrl('http://insecure.example.com/a.jpg'), false);
  assert.equal(isSafeCmsMediaUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeCmsMediaUrl('data:text/html;base64,PGgxPg=='), false);
});

test('isSafeExternalLinkUrl allows only https or empty', () => {
  assert.equal(isSafeExternalLinkUrl(''), true);
  assert.equal(isSafeExternalLinkUrl('https://instagram.com/suvari'), true);
  assert.equal(isSafeExternalLinkUrl('http://evil.com'), false);
  assert.equal(isSafeExternalLinkUrl('javascript:void(0)'), false);
});

test('sanitizeHexColor validates 6-digit hex and falls back safely', () => {
  assert.equal(sanitizeHexColor('#C9A45C', '#000000'), '#C9A45C');
  assert.equal(sanitizeHexColor('#123456', '#000000'), '#123456');
  assert.equal(sanitizeHexColor('red; background:url(x)', '#C9A45C'), '#C9A45C');
  assert.equal(sanitizeHexColor('#fff', '#C9A45C'), '#C9A45C');
});

test('toPublicDemoPayload excludes archived/draft products and strips admin/customer secrets', () => {
  const store = buildSeedDemoStore();
  store.products.push({
    ...store.products[0],
    id: 'hidden-prod-1',
    status: 'archived',
    nameAr: 'منتج مخفي',
    nameEn: 'Hidden Product',
  });
  store.admins.push({
    id: 'adm-1',
    username: 'suvari',
    displayName: 'SUVARI Owner',
    role: 'super_admin',
    active: true,
    salt: 'secret-salt',
    hashHex: 'secret-hash',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  const pub = toPublicDemoPayload(store);
  assert.equal(pub.products.some((p) => p.id === 'hidden-prod-1'), false);
  assert.equal('admins' in pub, false);
  assert.equal('customers' in pub, false);

  const adm = toAdminDemoPayload(store);
  assert.equal(adm.admins.length, 1);
  assert.equal('hashHex' in adm.admins[0], false);
  assert.equal('salt' in adm.admins[0], false);
});

test('computeAuthoritativeDemoOrder computes totals strictly from server catalog and ignores invalid items', () => {
  const store = buildSeedDemoStore();
  const activeProduct = store.products.find((p) => p.status === 'active' && p.available)!;
  const activeVariant = activeProduct.variants.find((v) => v.available)!;
  const activeZone = store.shippingZones.find((z) => z.active)!;

  const result = computeAuthoritativeDemoOrder(store, {
    customerName: 'أحمد محمود',
    customerPhone: '01012345678',
    governorateCode: activeZone.code,
    address: 'القاهرة الجديدة، التجمع الخامس',
    items: [{ productId: activeProduct.id, variantId: activeVariant.id, quantity: 2 }],
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    const expectedUnit = activeProduct.sellingPrice + (activeVariant.priceDelta || 0);
    const expectedSub = expectedUnit * 2;
    const expectedShipping = expectedSub >= store.settings.freeShippingThresholdEgp ? 0 : activeZone.feeEgp;
    assert.equal(result.order.subtotalEgp, expectedSub);
    assert.equal(result.order.shippingFeeEgp, expectedShipping);
    assert.equal(result.order.totalEgp, expectedSub + expectedShipping);
    assert.equal(result.order.isDemo, true);
    assert.equal(result.order.paymentMethod, 'cod_demo');
  }

  // Archived product must be rejected
  store.products.push({ ...activeProduct, id: 'arch-1', status: 'archived' });
  const rejected = computeAuthoritativeDemoOrder(store, {
    customerName: 'أحمد محمود',
    customerPhone: '01012345678',
    governorateCode: activeZone.code,
    address: 'القاهرة الجديدة، التجمع الخامس',
    items: [{ productId: 'arch-1', variantId: activeVariant.id, quantity: 1 }],
  });
  assert.equal(rejected.ok, false);
});

test('resetDemoCmsStore resets catalog/settings to defaults while preserving admin accounts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'suvari-cms-test-'));
  try {
    const initial = loadDemoCmsStore(tmpDir);
    initial.settings.brandName = 'CUSTOM TEMP';
    initial.admins.push({
      id: 'adm-owner',
      username: 'suvari',
      displayName: 'Owner',
      role: 'super_admin',
      active: true,
      salt: 'salt123',
      hashHex: 'hash123',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    saveDemoCmsStore(tmpDir, initial);

    const reset = resetDemoCmsStore(tmpDir);
    assert.equal(reset.settings.brandName, 'SUVARI');
    assert.equal(reset.admins.length, 1);
    assert.equal(reset.admins[0].username, 'suvari');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
