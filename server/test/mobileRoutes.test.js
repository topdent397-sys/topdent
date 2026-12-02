import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
process.env.JWT_SECRET = 'test-secret-used-only-by-automated-tests-12345';
process.env.HEALTHCHECK_SKIP_DB = 'true';
const [{ createApp }, { supabaseAdmin }] = await Promise.all([import('../src/index.js'), import('../src/config/supabase.js')]);
const actor = '00000000-0000-4000-8000-000000000001';
const productIds = ['00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000012'];
const fixture = (id, merchantId, personal = false) => ({
  id, name: 'جهاز أسنان', merchant_id: merchantId, stock_quantity: 5, price: 20, price_syp: 20, currency: 'SYP',
  status: 'approved', is_active: true, is_approved: true, updated_at: '2026-01-01T00:00:00',
  metadata: { seller_contact: { phone: 'PRIVATE-PHONE', name: 'PRIVATE-NAME' } },
  merchant: { id: merchantId, user_id: 'other-user', company_name: personal ? 'PRIVATE-NAME' : 'شركة', is_personal_seller: personal, province: 'دمشق', is_active: true, is_approved: true, approval_status: 'approved', delivery_enabled: false },
  images: [{ image_url: 'https://cdn.example.com/a.jpg', is_primary: true }, { image_url: 'https://cdn.example.com/b.jpg', is_primary: false }]
});
const products = [fixture(productIds[0], 'm1', true), fixture(productIds[1], 'm2')];

async function withApi(run) {
  const originalFrom = supabaseAdmin.from;
  const originalRpc = supabaseAdmin.rpc;
  const calls = [];
  let rpcCalls = 0;
  supabaseAdmin.rpc = async () => { rpcCalls += 1; return { data: true, error: null }; };
  supabaseAdmin.from = (table) => {
    const filters = [];
    let single = false;
    const builder = {
      select() { return this; }, eq(key, value) { filters.push([key, value]); return this; },
      in() { return this; }, order() { return this; }, range() { return this; }, limit() { return this; },
      or() { return this; }, insert() { return this; },
      maybeSingle() { single = true; return this; }, single() { single = true; return this; },
      then(resolve, reject) {
        calls.push({ table, filters });
        let data;
        if (table === 'users') data = { id: actor, role: 'customer', is_active: true, account_status: 'active', full_name: 'اسم المستخدم' };
        else if (table === 'user_role_assignments') data = [];
        else if (table === 'products') {
          const id = filters.find(([key]) => key === 'id')?.[1];
          data = id ? products.find((p) => p.id === id) : products;
        } else if (table === 'platform_delivery_rates') data = { speed: 'normal', same_province: 10, other_province: 20 };
        else if (table === 'audit_logs') data = null;
        else return Promise.reject(new Error(`Unexpected test query: ${table}`)).then(resolve, reject);
        return Promise.resolve({ data: single ? data : data, error: null, count: products.length }).then(resolve, reject);
      }
    };
    return builder;
  };
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const token = jwt.sign({ id: actor }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = (path, body, method = 'POST', authenticated = true) => fetch(`${base}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(authenticated ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {})
  });
  try { await run({ request, calls, rpcCalls: () => rpcCalls }); } finally {
    await new Promise((resolve) => server.close(resolve));
    supabaseAdmin.from = originalFrom; supabaseAdmin.rpc = originalRpc;
  }
}
test('Android product responses exclude private seller details and honor company filter', async () => {
  await withApi(async ({ request, calls }) => {
    const response = await request('/mobile/products?merchantId=00000000-0000-4000-8000-000000000002', null, 'GET', false);
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.equal(text.includes('PRIVATE'), false);
    assert.ok(calls.some((c) => c.filters.some(([key]) => key === 'merchant_id')));
    assert.equal(response.headers.get('cache-control'), 'no-store');
  });
});
test('Android checkout shares delivery fees while existing website quote remains unchanged', async () => {
  await withApi(async ({ request }) => {
    const body = { items: productIds.map((productId) => ({ productId, quantity: 1 })), deliverySpeed: 'normal', province: 'دمشق' };
    const mobileResponse = await request('/mobile/orders/quote', body);
    assert.equal(mobileResponse.status, 200);
    const mobile = await mobileResponse.json();
    assert.equal(mobile.deliveryCost, 10);
    assert.equal(mobile.total, 50);
    assert.equal(mobile.deliveryGroups.length, 1);
    assert.equal(JSON.stringify(mobile).includes('PRIVATE'), false);
    const web = await (await request('/orders/quote', body)).json();
    assert.equal(web.deliveryCost, 20);
    assert.equal(web.total, 60);
    assert.equal('deliveryGroups' in web, false);
  });
});
test('unauthenticated edits and edits to another user listing never reach database mutation', async () => {
  await withApi(async ({ request, rpcCalls }) => {
    const payload = { name: 'جهاز أسنان', category: 'أجهزة', description: 'وصف تفصيلي لمنتج أسنان', price: 10, currency: 'SYP', stockQuantity: 1, images: products[0].images.map((i) => i.image_url) };
    assert.equal((await request(`/mobile/listings/${productIds[0]}`, payload, 'PUT', false)).status, 401);
    assert.equal((await request(`/mobile/listings/${productIds[0]}`, payload, 'PUT')).status, 403);
    assert.equal(rpcCalls(), 0);
  });
});
