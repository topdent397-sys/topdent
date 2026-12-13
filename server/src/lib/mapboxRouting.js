import { supabaseAdmin } from '../config/supabase.js';

const DEFAULT_CENTER = { lat: 33.5138, lng: 36.2765 }; // Damascus center fallback
const DEFAULT_PRICE_PER_KM = 1500;
const ROAD_FALLBACK_FACTOR = 1.25;

// Approximate Syrian governorate centers used only if an older product lacks GPS coordinates.
const PROVINCE_CENTROIDS = {
  'دمشق': { lat: 33.5138, lng: 36.2765 },
  'ريف دمشق': { lat: 33.5167, lng: 36.4167 },
  'حلب': { lat: 36.2021, lng: 37.1343 },
  'حمص': { lat: 34.7324, lng: 36.7137 },
  'حماة': { lat: 35.1318, lng: 36.7578 },
  'اللاذقية': { lat: 35.5317, lng: 35.7918 },
  'طرطوس': { lat: 34.8959, lng: 35.8867 },
  'إدلب': { lat: 35.9306, lng: 36.6339 },
  'درعا': { lat: 32.6189, lng: 36.1021 },
  'السويداء': { lat: 32.7089, lng: 36.5695 },
  'القنيطرة': { lat: 33.1259, lng: 35.8246 },
  'دير الزور': { lat: 35.3359, lng: 40.1408 },
  'الرقة': { lat: 35.9506, lng: 39.0079 },
  'الحسكة': { lat: 36.5072, lng: 40.7485 }
};

export function getMapboxAccessToken() {
  return (process.env.MAPBOX_ACCESS_TOKEN || process.env.MAPBOX_API_KEY || '').trim();
}

export function isValidCoord(lat, lng) {
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
    && Number(lat) >= -90 && Number(lat) <= 90
    && Number(lng) >= -180 && Number(lng) <= 180;
}

export function haversineKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function provinceFallbackCoord(province) {
  if (province && PROVINCE_CENTROIDS[province.trim()]) {
    return PROVINCE_CENTROIDS[province.trim()];
  }
  return DEFAULT_CENTER;
}

export function extractProductLocation(product) {
  const metaLoc = product?.metadata?.pickup_location || product?.metadata?.pickupLocation || product?.pickup_location;
  if (metaLoc && isValidCoord(metaLoc.lat, metaLoc.lng)) {
    return {
      lat: Number(metaLoc.lat),
      lng: Number(metaLoc.lng),
      address: metaLoc.address || product.seller_area || product.seller_province || product.merchant?.province || null,
      approximate: false
    };
  }
  const fallback = provinceFallbackCoord(product?.seller_province || product?.merchant?.province);
  return {
    lat: fallback.lat,
    lng: fallback.lng,
    address: product?.seller_area || product?.seller_province || product?.merchant?.province || 'موقع افتراضي',
    approximate: true
  };
}

export async function getShippingSettings() {
  try {
    const { data, error } = await supabaseAdmin
      .from('settings')
      .select('key, value')
      .in('key', ['shipping_price_per_km', 'shipping_min_cost', 'default_driver_lat', 'default_driver_lng']);
    if (error) throw error;
    const map = new Map((data || []).map((row) => [row.key, row.value]));
    const pricePerKm = Number(map.get('shipping_price_per_km'));
    const minCost = Number(map.get('shipping_min_cost'));
    const defaultDriverLat = Number(map.get('default_driver_lat'));
    const defaultDriverLng = Number(map.get('default_driver_lng'));
    return {
      pricePerKm: Number.isFinite(pricePerKm) && pricePerKm >= 0 ? pricePerKm : DEFAULT_PRICE_PER_KM,
      minCost: Number.isFinite(minCost) && minCost >= 0 ? minCost : 0,
      defaultDriverLocation: isValidCoord(defaultDriverLat, defaultDriverLng)
        ? { lat: defaultDriverLat, lng: defaultDriverLng }
        : DEFAULT_CENTER
    };
  } catch {
    return {
      pricePerKm: DEFAULT_PRICE_PER_KM,
      minCost: 0,
      defaultDriverLocation: DEFAULT_CENTER
    };
  }
}

export async function resolveDriverOrigin(pickupStops, defaultDriverLocation = DEFAULT_CENTER, { customerProvince = null, merchantIds = [] } = {}) {
  try {
    const { data, error } = await supabaseAdmin
      .from('driver_profiles')
      .select('id, user_id, driver_type, company_id, is_active, is_available, vehicle_info, user:users(full_name, is_active), provinces:driver_provinces(province:provinces(name))')
      .eq('is_available', true);
    if (error) throw error;

    const wantedProvince = String(customerProvince || '').trim().toLowerCase();
    const eligible = (data || []).filter((driver) => {
      if (driver.driver_type === 'company' && !merchantIds.includes(driver.company_id)) return false;
      const assigned = (driver.provinces || []).map((row) => String(row.province?.name || '').trim().toLowerCase()).filter(Boolean);
      return !assigned.length || !wantedProvince || assigned.includes(wantedProvince);
    });
    const liveDrivers = eligible
      .filter((d) => d.is_active !== false && d.user?.is_active !== false)
      .map((d) => {
        const loc = d.vehicle_info?.current_location;
        if (!loc || !isValidCoord(loc.lat, loc.lng)) return null;
        return {
          driverId: d.id,
          driverName: d.user?.full_name || 'سائق TopDent',
          lat: Number(loc.lat),
          lng: Number(loc.lng),
          updatedAt: loc.updatedAt || null,
          source: 'live_driver'
        };
      })
      .filter(Boolean);

    if (liveDrivers.length) {
      const anchor = pickupStops[0] || defaultDriverLocation;
      liveDrivers.sort((a, b) => haversineKm(a, anchor) - haversineKm(b, anchor));
      return liveDrivers[0];
    }
  } catch {
    // Fall back to default depot location cleanly.
  }

  return {
    driverId: null,
    driverName: 'نقطة انطلاق سائق TopDent',
    lat: defaultDriverLocation.lat,
    lng: defaultDriverLocation.lng,
    updatedAt: null,
    source: 'default_depot'
  };
}

/**
 * Deduplicates nearby pickup stops (within ~35m) for the same merchant
 * and orders stops to minimize total distance from driver -> pickups -> customer.
 */
export function buildOrderedPickupStops(lines, driverOrigin, customerLocation) {
  const stops = [];
  for (const line of lines) {
    const loc = extractProductLocation(line.product);
    const merchantId = line.product.merchant_id;
    const companyName = line.product.merchant?.is_personal_seller
      ? 'TopDent'
      : (line.product.merchant?.company_name || 'شركة');

    const existing = stops.find(
      (stop) => stop.merchantId === merchantId && haversineKm(stop, loc) < 0.035
    );
    const itemSummary = {
      productId: line.product.id,
      name: line.product.name,
      quantity: line.quantity
    };
    if (existing) {
      existing.items.push(itemSummary);
    } else {
      stops.push({
        lat: loc.lat,
        lng: loc.lng,
        address: loc.address,
        approximate: loc.approximate,
        merchantId,
        companyName,
        items: [itemSummary]
      });
    }
  }

  if (stops.length <= 1) {
    return stops.map((s, idx) => ({ ...s, stopNumber: idx + 1 }));
  }

  // Nearest-neighbor ordering from driverOrigin, then 2-opt refinement considering customerDestination
  const remaining = [...stops];
  const ordered = [];
  let cursor = driverOrigin;
  while (remaining.length) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const d = haversineKm(cursor, remaining[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    ordered.push(picked);
    cursor = picked;
  }

  const totalPath = (seq) => {
    let sum = haversineKm(driverOrigin, seq[0]);
    for (let i = 0; i < seq.length - 1; i += 1) sum += haversineKm(seq[i], seq[i + 1]);
    sum += haversineKm(seq[seq.length - 1], customerLocation);
    return sum;
  };

  let improved = true;
  while (improved && ordered.length >= 2) {
    improved = false;
    for (let i = 0; i < ordered.length - 1; i += 1) {
      for (let j = i + 1; j < ordered.length; j += 1) {
        const candidate = [
          ...ordered.slice(0, i),
          ...ordered.slice(i, j + 1).reverse(),
          ...ordered.slice(j + 1)
        ];
        if (totalPath(candidate) + 1e-6 < totalPath(ordered)) {
          ordered.splice(0, ordered.length, ...candidate);
          improved = true;
        }
      }
    }
  }

  return ordered.map((s, idx) => ({ ...s, stopNumber: idx + 1 }));
}

export async function fetchMapboxDirections(waypoints, token = getMapboxAccessToken(), fetchImpl = fetch) {
  if (!token || waypoints.length < 2) return null;
  // Mapbox Directions supports up to 25 coordinates per request.
  const limited = waypoints.slice(0, 25);
  const coords = limited.map((p) => `${Number(p.lng).toFixed(6)},${Number(p.lat).toFixed(6)}`).join(';');
  const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${coords}?geometries=geojson&overview=full&steps=false&access_token=${encodeURIComponent(token)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response.ok) return null;
    const payload = await response.json();
    const route = payload?.routes?.[0];
    if (!route || !Number.isFinite(route.distance)) return null;
    return {
      distanceKm: Math.round((route.distance / 1000) * 100) / 100,
      durationMin: Math.round((route.duration / 60) * 10) / 10,
      geometry: route.geometry || null
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function fallbackRouteMetrics(waypoints) {
  let straightKm = 0;
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    straightKm += haversineKm(waypoints[i], waypoints[i + 1]);
  }
  const distanceKm = Math.round(straightKm * ROAD_FALLBACK_FACTOR * 100) / 100;
  const durationMin = Math.round((distanceKm / 35) * 60 * 10) / 10; // ~35 km/h urban average
  return {
    distanceKm,
    durationMin,
    geometry: {
      type: 'LineString',
      coordinates: waypoints.map((p) => [Number(p.lng), Number(p.lat)])
    }
  };
}

export function allocateShippingAcrossMerchants(merchantIds, totalShippingCost) {
  const uniqueIds = [...new Set(merchantIds)];
  const charges = new Map();
  if (!uniqueIds.length) return charges;
  const cents = Math.round(Number(totalShippingCost) * 100);
  if (!Number.isSafeInteger(cents) || cents < 0) throw new Error('Invalid shipping cost');
  uniqueIds.forEach((id, index) => {
    const share = (Math.floor(cents / uniqueIds.length) + (index < cents % uniqueIds.length ? 1 : 0)) / 100;
    charges.set(id, share);
  });
  return charges;
}

export async function calculateMultiStopShippingRoute({
  lines,
  customerLocation,
  customerProvince = null,
  settingsOverride = null,
  driverOriginOverride = null,
  fetchImpl = fetch
}) {
  if (!customerLocation || !isValidCoord(customerLocation.lat, customerLocation.lng)) {
    throw new Error('إحداثيات موقع الزبون غير صالحة');
  }
  const customer = {
    lat: Number(customerLocation.lat),
    lng: Number(customerLocation.lng),
    address: customerLocation.address || null
  };

  const settings = settingsOverride || await getShippingSettings();
  const initialStops = lines.map((line) => extractProductLocation(line.product));
  const driverOrigin = driverOriginOverride || await resolveDriverOrigin(initialStops, settings.defaultDriverLocation, { customerProvince, merchantIds: [...new Set(lines.map((line) => line.product.merchant_id))] });
  const pickupStops = buildOrderedPickupStops(lines, driverOrigin, customer);

  const waypoints = [driverOrigin, ...pickupStops, customer];
  const mapbox = await fetchMapboxDirections(waypoints, getMapboxAccessToken(), fetchImpl);
  const metrics = mapbox || fallbackRouteMetrics(waypoints);

  const rawCost = Math.round(metrics.distanceKm * settings.pricePerKm);
  const totalShippingCost = Math.max(settings.minCost || 0, rawCost);
  const merchantIds = lines.map((line) => line.product.merchant_id);
  const charges = allocateShippingAcrossMerchants(merchantIds, totalShippingCost);

  const route = {
    routingEngine: mapbox ? 'mapbox' : 'fallback',
    pricePerKm: settings.pricePerKm,
    minCost: settings.minCost || 0,
    totalDistanceKm: metrics.distanceKm,
    estimatedDurationMin: metrics.durationMin,
    totalShippingCost,
    currency: 'SYP',
    driverOrigin,
    pickupStops,
    customerDestination: customer,
    geometry: metrics.geometry,
    calculatedAt: new Date().toISOString()
  };

  return { route, charges, totalShippingCost };
}
