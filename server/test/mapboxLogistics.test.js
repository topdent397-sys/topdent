import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://example.supabase.co';
process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'test-anon-key';
process.env.SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || 'test-service-key';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-used-only-by-automated-tests-12345';

const [
  { allocateShippingAcrossMerchants, buildOrderedPickupStops, calculateMultiStopShippingRoute, haversineKm },
  { createOrderSchema, createProductSchema, driverLocationSchema, orderQuoteSchema, shippingSettingsSchema }
] = await Promise.all([
  import('../src/lib/mapboxRouting.js'),
  import('../src/validation/schemas.js')
]);

const mockLine = (id, merchantId, companyName, lat, lng, quantity = 1) => ({
  quantity,
  product: {
    id,
    name: `منتج ${id}`,
    merchant_id: merchantId,
    seller_province: 'دمشق',
    merchant: { id: merchantId, company_name: companyName, is_personal_seller: false, province: 'دمشق' },
    metadata: { pickup_location: { lat, lng, address: `موقع ${companyName}` } }
  }
});

test('buildOrderedPickupStops deduplicates same-merchant nearby products and orders stops efficiently', () => {
  const driver = { lat: 33.5000, lng: 36.2500 };
  const customer = { lat: 33.5400, lng: 36.3200 };
  const lines = [
    mockLine('p1', 'm1', 'شركة أ', 33.5300, 36.3000, 1),
    mockLine('p2', 'm1', 'شركة أ', 33.5301, 36.3001, 2), // within 35m of p1 -> merged
    mockLine('p3', 'm2', 'شركة ب', 33.5100, 36.2700, 1)  // closer to driver -> should be stop 1
  ];

  const stops = buildOrderedPickupStops(lines, driver, customer);
  assert.equal(stops.length, 2);
  assert.equal(stops[0].stopNumber, 1);
  assert.equal(stops[0].merchantId, 'm2');
  assert.equal(stops[1].stopNumber, 2);
  assert.equal(stops[1].merchantId, 'm1');
  assert.equal(stops[1].items.length, 2);
});

test('calculateMultiStopShippingRoute uses Mapbox Directions distance and admin pricePerKm', async () => {
  const prevToken = process.env.MAPBOX_ACCESS_TOKEN;
  process.env.MAPBOX_ACCESS_TOKEN = 'pk.test_token_123';
  try {
    const lines = [
      mockLine('p1', 'm1', 'شركة الشام', 33.5150, 36.2800, 1),
      mockLine('p2', 'm2', 'شركة النور', 33.5250, 36.2950, 2)
    ];
    const mockFetch = async (url) => {
      assert.ok(url.includes('api.mapbox.com/directions/v5/mapbox/driving/'));
      assert.ok(url.includes('access_token=pk.test_token_123'));
      return {
        ok: true,
        async json() {
          return {
            routes: [{
              distance: 12450, // 12.45 km
              duration: 1380,  // 23.0 min
              geometry: {
                type: 'LineString',
                coordinates: [[36.27, 33.51], [36.28, 33.515], [36.295, 33.525], [36.31, 33.535]]
              }
            }]
          };
        }
      };
    };

    const result = await calculateMultiStopShippingRoute({
      lines,
      customerLocation: { lat: 33.5350, lng: 36.3100, address: 'المزة - دمشق' },
      settingsOverride: { pricePerKm: 2000, minCost: 5000, defaultDriverLocation: { lat: 33.51, lng: 36.27 } },
      driverOriginOverride: { driverId: 'drv-1', driverName: 'أحمد السائق', lat: 33.51, lng: 36.27, source: 'live_driver' },
      fetchImpl: mockFetch
    });

    assert.equal(result.route.routingEngine, 'mapbox');
    assert.equal(result.route.totalDistanceKm, 12.45);
    assert.equal(result.route.estimatedDurationMin, 23);
    assert.equal(result.totalShippingCost, 24900); // 12.45 * 2000
    assert.equal(result.route.pickupStops.length, 2);
    assert.equal(result.charges.get('m1') + result.charges.get('m2'), 24900);
  } finally {
    if (prevToken === undefined) delete process.env.MAPBOX_ACCESS_TOKEN;
    else process.env.MAPBOX_ACCESS_TOKEN = prevToken;
  }
});

test('calculateMultiStopShippingRoute falls back cleanly when Mapbox token is unset', async () => {
  const prevToken = process.env.MAPBOX_ACCESS_TOKEN;
  delete process.env.MAPBOX_ACCESS_TOKEN;
  try {
    const lines = [mockLine('p1', 'm1', 'شركة أ', 33.52, 36.29, 1)];
    const result = await calculateMultiStopShippingRoute({
      lines,
      customerLocation: { lat: 33.53, lng: 36.30 },
      settingsOverride: { pricePerKm: 1000, minCost: 10000, defaultDriverLocation: { lat: 33.51, lng: 36.27 } },
      driverOriginOverride: { driverId: null, driverName: 'نقطة افتراضية', lat: 33.51, lng: 36.27, source: 'default_depot' }
    });
    assert.equal(result.route.routingEngine, 'fallback');
    assert.ok(result.route.totalDistanceKm > 0);
    assert.ok(result.totalShippingCost >= 10000);
    assert.equal(result.route.geometry.type, 'LineString');
    assert.equal(result.route.geometry.coordinates.length, 3);
  } finally {
    if (prevToken !== undefined) process.env.MAPBOX_ACCESS_TOKEN = prevToken;
  }
});

test('allocateShippingAcrossMerchants reconciles integer cents across multiple companies', () => {
  const charges = allocateShippingAcrossMerchants(['m1', 'm2', 'm3'], 10000);
  const sum = [...charges.values()].reduce((a, b) => a + b, 0);
  assert.equal(Math.round(sum * 100), 1000000);
  assert.ok(haversineKm({ lat: 33.5138, lng: 36.2765 }, { lat: 33.5238, lng: 36.2865 }) > 1);
});

test('validation schemas accept pickupLocation, customerLocation, driverLocation, and shippingSettings', () => {
  const productCheck = createProductSchema.safeParse({
    name: 'جهاز أشعة',
    category: 'أجهزة',
    description: 'جهاز أشعة سنية حديث مع ضمان كامل',
    condition: 'new',
    price: 1500000,
    currency: 'SYP',
    stockQuantity: 3,
    images: ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg'],
    pickupLocation: { lat: 33.5138, lng: 36.2765, address: 'دمشق - المزة' }
  });
  assert.equal(productCheck.success, true);

  const quoteCheck = orderQuoteSchema.safeParse({
    items: [{ productId: '00000000-0000-4000-8000-000000000011', quantity: 2 }],
    customerLocation: { lat: 33.52, lng: 36.29, address: 'شارع الحمرا' }
  });
  assert.equal(quoteCheck.success, true);

  const orderCheck = createOrderSchema.safeParse({
    items: [{ productId: '00000000-0000-4000-8000-000000000011', quantity: 1 }],
    deliverySpeed: 'normal',
    customerName: 'د. سليم محمد',
    customerPhone: '+963911223344',
    province: 'دمشق',
    area: 'المزة',
    address: 'المزة فيلات شرقية بناء 12',
    customerLocation: { lat: 33.51, lng: 36.25, address: 'المزة' },
    acceptsReturnPolicy: true
  });
  assert.equal(orderCheck.success, true);

  assert.equal(driverLocationSchema.safeParse({ lat: 33.51, lng: 36.27, heading: 90, speed: 30 }).success, true);
  assert.equal(shippingSettingsSchema.safeParse({ pricePerKm: 2500, minCost: 5000, defaultDriverLat: 33.51, defaultDriverLng: 36.27 }).success, true);
});
