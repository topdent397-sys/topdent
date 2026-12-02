import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { publicMobileProduct, groupMobileDeliveries } from '../src/lib/mobileCommerce.js';
import { createProductSchema } from '../src/validation/schemas.js';

const require = createRequire(import.meta.url);
const { accessFor, numberInput, listingPayload, validateListing, imageUrls, totalsByCurrency, orderBucket } = require('../../mobile/src/domain.cjs');
const form = {
  name: 'جهاز أسنان', nameEn: 'Dental device', category: 'أجهزة', description: 'جهاز أسنان جديد بوصف تفصيلي',
  condition: 'new', price: '١٢٫٥', currency: 'USD', stockQuantity: '٢', manufacturer: 'KaVo',
  countryOfOrigin: 'ألمانيا', sellerProvince: 'دمشق', sellerUniversity: '', sellerName: 'اسم المستخدم',
  sellerPhone: '+963911111111', sellerWhatsapp: '', deliveryInsideProvince: false,
  deliveryOutsideProvince: true, defects: 'لا يوجد', usageDurationMonths: '', sellerDeclaration: false, platformFeeAccepted: false
};
const images = ['https://cdn.example.com/one.jpg', 'https://cdn.example.com/two.jpg'];

test('Android listing payload matches the strict live create-product contract', () => {
  assert.equal(validateListing(form, 2), '');
  const payload = listingPayload(form, images);
  assert.equal(createProductSchema.safeParse(payload).success, true);
  assert.equal(payload.price, 12.5);
  assert.equal(payload.stockQuantity, 2);
  assert.equal('sellerPhone' in payload, false);
  assert.equal(payload.metadata.seller_contact.phone, form.sellerPhone);
  assert.equal(payload.deliveryProvider, 'platform');
});
test('Android validation rejects invalid numbers and incomplete used-product declarations', () => {
  for (const price of ['NaN', 'Infinity', '0', '-2']) assert.ok(validateListing({ ...form, price }, 2));
  for (const stockQuantity of ['1.5', '0', 'abc']) assert.ok(validateListing({ ...form, stockQuantity }, 2));
  assert.ok(validateListing({ ...form, condition: 'used' }, 2));
  const used = { ...form, condition: 'used', usageDurationMonths: '٦', defects: 'لا يوجد', sellerDeclaration: true, platformFeeAccepted: true };
  assert.equal(validateListing(used, 2), '');
  assert.equal(createProductSchema.safeParse(listingPayload(used, images)).success, true);
  assert.ok(validateListing(form, 1));
  assert.ok(validateListing({ ...form, sellerProvince: '' }, 2));
});
test('Arabic and Persian numeric inputs normalize without silently accepting malformed strings', () => {
  assert.equal(numberInput('۱٬۲۳۴٫۵'), 1234.5);
  assert.equal(numberInput('١٢'), 12);
  assert.ok(Number.isNaN(numberInput('12abc')));
});
test('customers and drivers never receive administration routes', () => {
  assert.equal(accessFor(null).operations, false);
  assert.equal(accessFor({ role: 'customer', roles: ['customer'] }).operations, false);
  assert.deepEqual(accessFor({ role: 'driver', roles: ['platform_driver'] }), { admin: false, company: false, driver: true, operations: true });
  assert.equal(accessFor({ role: 'customer', roles: ['company_admin'] }).company, true);
  assert.equal(accessFor({ role: 'customer', roles: ['platform_admin'] }).admin, true);
  assert.equal(accessFor({ role: 'customer', hasGlobalScope: true }).admin, false);
  assert.equal(accessFor({ role: 'manager', roles: ['company_manager'] }).admin, false);
  assert.equal(accessFor({ role: 'manager', roles: ['company_manager'] }).company, true);
});
test('buyer projection removes all contact and delivery internals including personal seller names', () => {
  const result = publicMobileProduct({
    id: 'p', name: 'منتج', manufacturer: 'KaVo', seller_phone: 'private', sellerName: 'private',
    merchant: { company_name: 'private-person', phone: 'private', user_id: 'private', is_personal_seller: true },
    metadata: { seller_contact: { phone: 'private', name: 'private' } }, delivery_inside_province: true,
    images: [{ image_url: images[0], is_primary: true, private_field: 'private' }]
  });
  assert.equal(JSON.stringify(result).includes('private'), false);
  assert.equal('metadata' in result, false);
  assert.equal('merchant' in result, false);
  assert.equal('delivery_inside_province' in result, false);
  assert.equal(result.listing_company, 'TopDent');
  assert.equal(result.manufacturer, 'KaVo');
});
test('business display name stays visible, not personal seller identity', () => {
  assert.equal(publicMobileProduct({ merchant: { company_name: 'شركة أسنان', is_personal_seller: false } }).listing_company, 'شركة أسنان');
});
test('image gallery preserves the primary image and deduplicates all supported shapes', () => {
  assert.deepEqual(imageUrls({ images: [{ image_url: images[1] }, { image_url: images[0], is_primary: true }], image_url: images[0] }), images);
  assert.deepEqual(imageUrls({ images: JSON.stringify(images) }), images);
  assert.deepEqual(imageUrls({ images: 'javascript:alert(1)' }), []);
});
test('cart never adds USD and SYP into a misleading single-currency total', () => {
  assert.deepEqual(totalsByCurrency([{ product: { price: 5, currency: 'USD' }, quantity: 2 }, { product: { price: 100, currency: 'SYP' }, quantity: 3 }]), { USD: 10, SYP: 300 });
});
test('order sections separate approval, delivery, completion, and closed orders', () => {
  assert.equal(orderBucket('new'), 'pending');
  assert.equal(orderBucket('in_delivery'), 'delivery');
  assert.equal(orderBucket('completed'), 'completed');
  assert.equal(orderBucket('cancelled'), 'closed');
});
const entry = (id, merchantId, cost, quantity = 1) => ({ cost, line: { product: { id, merchant_id: merchantId, name: id }, quantity } });
test('delivery charge is shared by equal tariffs across merchants, preserving accounting totals', () => {
  const result = groupMobileDeliveries([entry('a', 'm1', 10), entry('b', 'm2', 10), entry('c', 'm1', 20)], 'normal');
  assert.equal(result.deliveryGroups.length, 2);
  assert.equal(result.deliveryGroups[0].items.length, 2);
  assert.equal(result.charges.get('m1'), 25);
  assert.equal(result.charges.get('m2'), 5);
  assert.equal([...result.charges.values()].reduce((a, b) => a + b, 0), 30);
});
test('multiple products from one merchant share one fee and allocation reconciles to the cent', () => {
  const result = groupMobileDeliveries([entry('a', 'm1', 10.01), entry('b', 'm1', 10.01), entry('c', 'm2', 10.01), entry('d', 'm3', 10.01)], 'urgent');
  assert.equal(result.deliveryGroups.length, 1);
  assert.equal(result.charges.get('m1'), 3.34);
  assert.equal(result.charges.get('m2'), 3.34);
  assert.equal(result.charges.get('m3'), 3.33);
  assert.equal(result.deliveryGroups[0].speed, 'urgent');
  assert.throws(() => groupMobileDeliveries([entry('a', 'm', -1)], 'normal'));
});
