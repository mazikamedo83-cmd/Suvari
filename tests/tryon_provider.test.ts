import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getProviderMetadata,
  runTryOnCloudVton,
  selectActiveProvider,
  sha256Short,
  validateTryOnCloudBaseUrl,
} from '../src/lib/tryonProviders.ts';
import {
  computeSuitProportionMetrics,
  evaluateSizeFit,
} from '../src/components/VirtualTryOn3D.tsx';

test('selectActiveProvider prioritizes tryoncloud when key and valid HTTPS base URL exist', () => {
  assert.equal(
    selectActiveProvider({
      providerMode: 'auto',
      tryOnCloudApiKey: 'tk_dev_v1_test_key',
      demoMode: true,
    }),
    'tryoncloud'
  );
  assert.equal(selectActiveProvider({ providerMode: 'tryoncloud' }), 'tryoncloud');
});

test('selectActiveProvider falls back to demo-idm-vton in auto mode when no keys are configured', () => {
  assert.equal(selectActiveProvider({}), 'demo-idm-vton');
  assert.equal(selectActiveProvider({ providerMode: 'auto', demoMode: true }), 'demo-idm-vton');
});

test('selectActiveProvider prioritizes selfhost-fashn-v15 over cloud and demo when no tryoncloud key exists', () => {
  const provider = selectActiveProvider({
    providerMode: 'auto',
    selfHostUrl: 'https://vton.suvari-shop.local',
    selfHostToken: 'a_very_secure_token_123456',
    fashnApiKey: 'fashn_key_example',
    demoMode: false,
  });
  assert.equal(provider, 'selfhost-fashn-v15');
});

test('selectActiveProvider ignores selfhost when token is too short and falls back appropriately', () => {
  const provider = selectActiveProvider({
    providerMode: 'auto',
    selfHostUrl: 'https://vton.suvari-shop.local',
    selfHostToken: 'short',
    fashnApiKey: 'fashn_key_example',
    demoMode: false,
  });
  assert.equal(provider, 'fashn-cloud');
});

test('selectActiveProvider respects DEMO_MODE by refusing fashn-cloud in auto mode', () => {
  const provider = selectActiveProvider({
    providerMode: 'auto',
    fashnApiKey: 'fashn_key_example',
    demoMode: true,
  });
  assert.equal(provider, 'demo-idm-vton');
});

test('selectActiveProvider honors explicit VTON_PROVIDER overrides', () => {
  assert.equal(selectActiveProvider({ providerMode: 'tryoncloud' }), 'tryoncloud');
  assert.equal(selectActiveProvider({ providerMode: 'selfhost' }), 'selfhost-fashn-v15');
  assert.equal(selectActiveProvider({ providerMode: 'fashn' }), 'fashn-cloud');
  assert.equal(selectActiveProvider({ providerMode: 'demo' }), 'demo-idm-vton');
});

test('validateTryOnCloudBaseUrl permits external HTTPS only and blocks localhost/private/HTTP', () => {
  assert.equal(validateTryOnCloudBaseUrl('https://www.tryoncloud.com/api/v1').ok, true);
  assert.equal(validateTryOnCloudBaseUrl('http://www.tryoncloud.com/api/v1').ok, false);
  assert.equal(validateTryOnCloudBaseUrl('https://localhost:3000/api/v1').ok, false);
  assert.equal(validateTryOnCloudBaseUrl('https://127.0.0.1/api/v1').ok, false);
  assert.equal(validateTryOnCloudBaseUrl('https://192.168.1.10/api/v1').ok, false);
});

test('runTryOnCloudVton rejects cleanly when VTON_API_KEY is missing without network calls', async () => {
  const res = await runTryOnCloudVton(
    {
      personImageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      garmentImageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      garmentDescription: 'Black suit',
      category: 'tops',
      garmentPhotoType: 'model',
    },
    { apiKey: '', requireFreeOnly: true }
  );
  assert.equal(res.ok, false);
  assert.equal(res.errorCode, 'NO_KEY');
  assert.equal(res.chargeRefundedOrNone, true);
});

test('runTryOnCloudVton blocks paid credit calls when requireFreeOnly=true (unit mock)', async () => {
  const origFetch = globalThis.fetch;
  let generateCalled = false;
  globalThis.fetch = (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.endsWith('/credits')) {
      return new Response(
        JSON.stringify({
          credits_remaining: 50,
          free_remaining: 0,
          purchased_remaining: 50,
          purchased_total: 50,
          spends_from: 'purchased',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.endsWith('/generate')) {
      generateCalled = true;
    }
    return new Response('unexpected', { status: 500 });
  }) as typeof fetch;

  try {
    const res = await runTryOnCloudVton(
      {
        personImageDataUrl: 'data:image/png;base64,' + Buffer.from('SUVARI_PERSON').toString('base64'),
        garmentImageDataUrl: 'data:image/png;base64,' + Buffer.from('SUVARI_GARMENT').toString('base64'),
        garmentDescription: 'Navy suit',
        category: 'tops',
        garmentPhotoType: 'model',
      },
      { apiKey: 'tk_dev_v1_mock_test', requireFreeOnly: true }
    );
    assert.equal(res.ok, false);
    assert.equal(res.errorCode, 'PAID_CALL_BLOCKED');
    assert.equal(res.quotaExceeded, true);
    assert.equal(generateCalled, false, 'POST /generate must NEVER be called when free_remaining=0');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('runTryOnCloudVton rejects X-Mock: 1 responses so mock output is never shown as AI (unit mock)', async () => {
  const origFetch = globalThis.fetch;
  const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03]);
  globalThis.fetch = (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.endsWith('/credits')) {
      return new Response(
        JSON.stringify({
          credits_remaining: 10,
          free_remaining: 10,
          purchased_remaining: 0,
          purchased_total: 0,
          spends_from: 'free_allowance',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(fakePng, {
      status: 200,
      headers: { 'Content-Type': 'image/png', 'X-Mock': '1' },
    });
  }) as typeof fetch;

  try {
    const res = await runTryOnCloudVton(
      {
        personImageDataUrl: 'data:image/png;base64,' + Buffer.from('SUVARI_PERSON').toString('base64'),
        garmentImageDataUrl: 'data:image/png;base64,' + Buffer.from('SUVARI_GARMENT').toString('base64'),
        garmentDescription: 'Charcoal suit',
        category: 'tops',
        garmentPhotoType: 'model',
      },
      { apiKey: 'tk_dev_v1_mock_test', requireFreeOnly: true }
    );
    assert.equal(res.ok, false);
    assert.equal(res.errorCode, 'OUTPUT_IS_MOCK');
    assert.equal(res.chargeRefundedOrNone, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('getProviderMetadata exposes honest privacy retention notes for TryOnCloud & ZeroGPU', () => {
  const toc = getProviderMetadata('tryoncloud');
  assert.equal(toc.billingRequired, false);
  assert.match(toc.retentionNoteEn, /55 days/i);
  assert.match(toc.officialDocsUrl || '', /tryoncloud\.com\/docs/);

  const demo = getProviderMetadata('demo-idm-vton');
  assert.equal(demo.kind, 'demo');
  assert.equal(demo.billingRequired, false);
  assert.match(demo.licenseNoteEn, /CC BY-NC-SA 4\.0/);
  assert.match(demo.retentionNoteEn, /not guaranteed/i);
  assert.match(demo.retentionNoteAr, /لا يمكننا ضمان الحذف/);

  const self = getProviderMetadata('selfhost-fashn-v15');
  assert.equal(self.kind, 'selfhost');
  assert.equal(self.billingRequired, false);
  assert.match(self.licenseNoteEn, /NVIDIA/i);
});

test('sha256Short is deterministic for identical images and distinct for different images', () => {
  const imgA = 'data:image/png;base64,' + Buffer.from('SUVARI_IMAGE_ALPHA').toString('base64');
  const imgB = 'data:image/png;base64,' + Buffer.from('SUVARI_IMAGE_BETA').toString('base64');
  assert.equal(sha256Short(imgA), sha256Short(imgA));
  assert.notEqual(sha256Short(imgA), sha256Short(imgB));
  assert.equal(sha256Short(imgA).length, 16);
});

test('evaluateSizeFit differentiates EU sizes 42, 44, 52, and handles non-numeric sizes', () => {
  const s42 = evaluateSizeFit(178, 78, '42');
  const s44 = evaluateSizeFit(178, 78, '44');
  const s52 = evaluateSizeFit(178, 78, '52');
  const s60 = evaluateSizeFit(178, 78, '60');
  const sUnknown = evaluateSizeFit(178, 78, 'STD');

  assert.equal(s42.verdict, 'too_tight');
  assert.equal(s44.verdict, 'too_tight');
  assert.equal(s52.verdict, 'ideal');
  assert.equal(s60.verdict, 'too_loose');
  assert.equal(sUnknown.verdict, 'unknown');

  assert.ok(s42.deltaCm !== null && s44.deltaCm !== null && s52.deltaCm !== null);
  assert.equal(s44.deltaCm - s42.deltaCm, 4, 'Each +2 EU size adds 4 cm garment chest');
  assert.ok(s52.deltaCm > s44.deltaCm);
  assert.ok(s52.widthPercent > s44.widthPercent);
  assert.ok(s60.widthPercent > s52.widthPercent);
});

test('computeSuitProportionMetrics visibly scales 42 < 44 < 52 < 58 with tension/loose indicators', () => {
  const m42 = computeSuitProportionMetrics(178, 78, 42);
  const m44 = computeSuitProportionMetrics(178, 78, 44);
  const m52 = computeSuitProportionMetrics(178, 78, 52);
  const m58 = computeSuitProportionMetrics(178, 78, 58);

  assert.ok(m42.garmentScaleX < m44.garmentScaleX);
  assert.ok(m44.garmentScaleX < m52.garmentScaleX);
  assert.ok(m52.garmentScaleX < m58.garmentScaleX);
  assert.ok(m42.garmentScaleY < m44.garmentScaleY);
  assert.ok(m44.garmentScaleY < m52.garmentScaleY);
  assert.ok(m52.garmentScaleY < m58.garmentScaleY);

  assert.ok(m42.tensionOpacity > m44.tensionOpacity);
  assert.equal(m52.tensionOpacity, 0);
  assert.equal(m52.looseOpacity, 0);
  assert.ok(m58.looseOpacity > 0.5);
});
