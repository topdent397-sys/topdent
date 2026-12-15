import crypto from 'crypto';
import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { verifyToken, requireRole } from '../middleware/auth.js';
import { requireAnyPermission, requirePermission } from '../middleware/permissions.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, AppError, audit, normalizeArabic, pageRange, notify } from '../lib/http.js';
import { assertOrderAccess, getOrderWithRelations, roleCanTransition, transitionOrder } from '../lib/orderWorkflow.js';
import { assertCompanyScope } from '../middleware/scope.js';
import { assignDriverSchema, createOrderSchema, driverMerchantMessageSchema, driverProofSchema, idParamsSchema, moneyReceiptSchema, orderQuoteSchema, orderStatusSchema } from '../validation/schemas.js';
import { groupMobileDeliveries } from '../lib/mobileCommerce.js';
import { calculateMultiStopShippingRoute } from '../lib/mapboxRouting.js';

const router = express.Router();
const nowIso = () => new Date().toISOString();
const orderNumber = (prefix = 'TD') => `${prefix}-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

function asNumber(value) {
  return Number(value || 0);
}

function safeProductSnapshot(product) {
  return {
    id: product.id,
    name: product.name,
    code: product.code,
    condition: product.condition,
    category: product.category,
    originalPrice: asNumber(product.price),
    currency: product.currency,
    priceSyp: asNumber(product.price_syp),
    dollarRateSnapshot: product.dollar_rate_snapshot,
    manufacturer: product.manufacturer,
    countryOfOrigin: product.country_of_origin,
    warrantyDetails: product.warranty_details,
    images: product.images || []
  };
}

async function collectCheckoutLines(items) {
  const productIds = items.map((item) => item.productId);
  const { data: products, error } = await supabaseAdmin.from('products').select(`
    *, merchant:merchants!inner(id, user_id, company_name, province, area, dollar_rate, delivery_enabled, is_active, is_approved, approval_status), images:product_images(image_url, is_primary)
  `).in('id', productIds).eq('is_active', true).eq('is_approved', true).eq('status', 'approved');
  if (error) throw error;
  if ((products || []).length !== items.length) throw new AppError(404, 'أحد المنتجات لم يعد متاحاً', 'PRODUCT_UNAVAILABLE');
  const byId = new Map(products.map((product) => [product.id, product]));
  return items.map((item) => {
    const product = byId.get(item.productId);
    if (!product) throw new AppError(404, 'أحد المنتجات لم يعد متاحاً', 'PRODUCT_UNAVAILABLE');
    if (item.quantity > product.stock_quantity) throw new AppError(409, `المخزون غير كافٍ للمنتج: ${product.name}`, 'INSUFFICIENT_STOCK');
    if (!product.merchant.is_active || !product.merchant.is_approved || product.merchant.approval_status !== 'approved') {
      throw new AppError(409, 'الشركة البائعة غير متاحة حالياً', 'MERCHANT_UNAVAILABLE');
    }
    return { ...item, product, unitSyp: asNumber(product.price_syp), lineSyp: asNumber(product.price_syp) * item.quantity };
  });
}

async function deliveryQuoteForMerchant(merchant, deliverySpeed, province, provider = 'auto', productLines = []) {
  const customCosts = productLines.map((line) => line.product.delivery_cost_by_province?.[province]).filter((value) => value !== undefined && value !== null && Number.isFinite(Number(value)));
  if (customCosts.length) {
    const cost = Math.max(...customCosts.map(Number));
    return { cost, snapshot: { provider: 'product', providerName: 'تكلفة المنتج المخصصة', speed: deliverySpeed, sameProvince: normalizeArabic(merchant.province) === normalizeArabic(province), merchantProvince: merchant.province, customerProvince: province, cost, capturedAt: nowIso() } };
  }
  const useMerchant = provider === 'merchant' || (provider === 'auto' && merchant.delivery_enabled !== false);
  const sameProvince = normalizeArabic(merchant.province) === normalizeArabic(province);
  const table = useMerchant ? 'delivery_rates' : 'platform_delivery_rates';
  const filter = useMerchant ? { merchant_id: merchant.id } : {};
  let rateQuery = supabaseAdmin.from(table).select('*').eq('speed', deliverySpeed);
  Object.entries(filter).forEach(([key, value]) => { rateQuery = rateQuery.eq(key, value); });
  const { data: rate, error } = await rateQuery.maybeSingle();
  if (error) throw error;
  if (!rate) throw new AppError(400, useMerchant ? `خدمة التوصيل غير مهيأة لدى ${merchant.company_name} للسرعة المطلوبة` : 'تعرفة توصيل TopDent غير مهيأة للسرعة المطلوبة', 'DELIVERY_NOT_CONFIGURED');
  const cost = asNumber(sameProvince ? rate.same_province : rate.other_province);
  return { cost, snapshot: { provider: useMerchant ? 'merchant' : 'platform', providerName: useMerchant ? merchant.company_name : 'TopDent', speed: deliverySpeed, sameProvince, merchantProvince: merchant.province, customerProvince: province, cost, capturedAt: nowIso() } };
}

async function eligibleDiscount(discountCode, userId, lines) {
  if (!discountCode) return null;
  const { data: discount, error } = await supabaseAdmin.from('discount_codes').select('*, products:discount_code_products(product_id)').eq('code', discountCode).eq('is_active', true).maybeSingle();
  if (error) throw error;
  if (!discount) throw new AppError(400, 'رمز الخصم غير صالح', 'INVALID_DISCOUNT');
  const current = new Date();
  if ((discount.starts_at && new Date(discount.starts_at) > current) || (discount.expires_at && new Date(discount.expires_at) <= current)) throw new AppError(400, 'رمز الخصم غير متاح في هذا الوقت', 'DISCOUNT_INACTIVE');
  const scopedProducts = new Set((discount.products || []).map((link) => link.product_id));
  const eligibleLines = lines.filter((line) => {
    const merchantMatches = !discount.merchant_id || discount.merchant_id === line.product.merchant_id;
    const productMatches = scopedProducts.size === 0 || scopedProducts.has(line.product.id);
    return merchantMatches && productMatches;
  });
  const eligibleSubtotal = eligibleLines.reduce((total, line) => total + line.lineSyp, 0);
  if (!eligibleLines.length) throw new AppError(400, 'رمز الخصم لا ينطبق على منتجات السلة', 'DISCOUNT_NOT_APPLICABLE');
  if (eligibleSubtotal < asNumber(discount.min_order_amount)) throw new AppError(400, 'لم يصل الطلب إلى الحد الأدنى لاستخدام رمز الخصم', 'DISCOUNT_MINIMUM_NOT_MET');
  const amount = discount.discount_amount !== null ? Math.min(eligibleSubtotal, asNumber(discount.discount_amount)) : eligibleSubtotal * asNumber(discount.discount_percentage) / 100;
  return { discount, eligibleLines, eligibleSubtotal, amount };
}

function groupLines(lines) {
  const groups = new Map();
  for (const line of lines) {
    const merchantId = line.product.merchant_id;
    if (!groups.has(merchantId)) groups.set(merchantId, { merchant: line.product.merchant, lines: [] });
    groups.get(merchantId).lines.push(line);
  }
  return [...groups.values()];
}

export async function buildQuote({ items, deliverySpeed = 'normal', province = 'دمشق', discountCode, userId, mobileCheckout = false, customerLocation = null }) {
  const lines = await collectCheckoutLines(items);
  const groups = groupLines(lines);
  const discountInfo = await eligibleDiscount(discountCode, userId, lines);
  const merchantQuotes = [];
  const routeDelivery = (mobileCheckout && customerLocation)
    ? await calculateMultiStopShippingRoute({ lines, customerLocation, customerProvince: province })
    : null;
  const mobileDelivery = (!routeDelivery && mobileCheckout) ? groupMobileDeliveries(await Promise.all(lines.map(async (line) => {
    const delivery = await deliveryQuoteForMerchant(
      { ...line.product.merchant, province: line.product.seller_province || line.product.merchant.province },
      deliverySpeed, province, 'platform', [line]
    );
    return { line, cost: delivery.cost };
  })), deliverySpeed) : null;
  for (const group of groups) {
    const provider = group.lines.some((line) => line.product.delivery_provider === 'platform') ? 'platform' : (group.lines.some((line) => line.product.delivery_provider === 'merchant') ? 'merchant' : 'auto');
    const delivery = routeDelivery ? {
      cost: routeDelivery.charges.get(group.merchant.id) || 0,
      snapshot: {
        provider: 'platform_mapbox',
        providerName: 'TopDent',
        speed: deliverySpeed,
        customerProvince: province,
        cost: routeDelivery.charges.get(group.merchant.id) || 0,
        totalRouteShippingCost: routeDelivery.totalShippingCost,
        totalDistanceKm: routeDelivery.route.totalDistanceKm,
        pricePerKm: routeDelivery.route.pricePerKm,
        sharedDelivery: true,
        route: routeDelivery.route,
        capturedAt: nowIso()
      }
    } : mobileDelivery ? {
      cost: mobileDelivery.charges.get(group.merchant.id) || 0,
      snapshot: { provider: 'platform', providerName: 'TopDent', speed: deliverySpeed, customerProvince: province, cost: mobileDelivery.charges.get(group.merchant.id) || 0, sharedDelivery: true, capturedAt: nowIso() }
    } : await deliveryQuoteForMerchant(group.merchant, deliverySpeed, province, provider, group.lines);
    const subtotal = group.lines.reduce((total, line) => total + line.lineSyp, 0);
    const eligibleSubtotal = discountInfo ? group.lines.filter((line) => discountInfo.eligibleLines.includes(line)).reduce((total, line) => total + line.lineSyp, 0) : 0;
    const discountAmount = discountInfo && eligibleSubtotal ? discountInfo.amount * (eligibleSubtotal / discountInfo.eligibleSubtotal) : 0;
    merchantQuotes.push({
      merchant: group.merchant,
      lines: group.lines,
      subtotal,
      discountAmount,
      delivery,
      total: subtotal - discountAmount + delivery.cost
    });
  }
  const subtotal = merchantQuotes.reduce((total, quote) => total + quote.subtotal, 0);
  const discountAmount = merchantQuotes.reduce((total, quote) => total + quote.discountAmount, 0);
  const deliveryCost = merchantQuotes.reduce((total, quote) => total + quote.delivery.cost, 0);
  const routeDeliveryGroups = routeDelivery ? [{
    id: `route:${routeDelivery.route.totalDistanceKm}`,
    speed: deliverySpeed,
    speedLabel: `مسار السائق (${routeDelivery.route.totalDistanceKm} كم)`,
    deliveryCost: routeDelivery.totalShippingCost,
    items: lines.map((line) => ({ productId: line.product.id, name: line.product.name, quantity: line.quantity }))
  }] : null;
  return {
    lines,
    merchantQuotes,
    discountInfo,
    subtotal,
    discountAmount,
    deliveryCost,
    total: subtotal - discountAmount + deliveryCost,
    ...(routeDelivery ? { route: routeDelivery.route, deliveryGroups: routeDeliveryGroups } : {}),
    ...(mobileDelivery ? { deliveryGroups: mobileDelivery.deliveryGroups } : {})
  };
}

router.post('/quote', verifyToken, requireRole(['customer']), validate({ body: orderQuoteSchema }), asyncHandler(async (req, res) => {
  const quote = await buildQuote({ ...req.body, userId: req.user.id });
  res.json({
    currency: 'SYP', subtotal: quote.subtotal, discountAmount: quote.discountAmount, deliveryCost: quote.deliveryCost, total: quote.total,
    merchants: quote.merchantQuotes.map((entry) => ({ merchantId: entry.merchant.id, merchantName: entry.merchant.company_name, subtotal: entry.subtotal, discountAmount: entry.discountAmount, deliveryCost: entry.delivery.cost, total: entry.total, delivery: entry.delivery.snapshot }))
  });
}));

async function notifyPlatformAdmins(title, message, orderId) {
  try {
    const [{ data: legacyAdmins }, { data: rbacAdmins }] = await Promise.all([
      supabaseAdmin.from('users').select('id').eq('role', 'admin').eq('is_active', true),
      supabaseAdmin.from('user_role_assignments').select('user_id, role:roles!inner(key)').eq('is_active', true).in('role.key', ['platform_owner', 'platform_admin'])
    ]);
    const adminIds = [...new Set([
      ...(legacyAdmins || []).map((u) => u.id),
      ...(rbacAdmins || []).map((r) => r.user_id)
    ])].filter(Boolean);
    for (const adminId of adminIds) {
      await notify(adminId, 'admin_new_order', title, message, orderId);
    }
  } catch (err) {
    console.warn('notifyPlatformAdmins skipped:', err?.message || err);
  }
}

export const createOrderHandler = asyncHandler(async (req, res) => {
  const request = req.body;
  const quote = await buildQuote({
    ...request,
    userId: req.user.id,
    mobileCheckout: req.mobileCheckout === true,
    customerLocation: request.customerLocation || null
  });
  const reserved = [];
  const createdOrderIds = [];
  let discountConsumed = false;
  let parentOrderId = null;
  try {
    for (const line of quote.lines) {
      const { data: reservedStock, error } = await supabaseAdmin.rpc('reserve_product_stock', { product_uuid: line.product.id, requested_quantity: line.quantity });
      if (error) throw error;
      if (!reservedStock) throw new AppError(409, `تم تحديث المخزون، لم تعد الكمية متاحة للمنتج: ${line.product.name}`, 'INSUFFICIENT_STOCK');
      reserved.push(line);
    }

    const parentNumber = orderNumber('TDP');
    const parent = {
      order_number: parentNumber,
      user_id: req.user.id,
      merchant_id: null,
      parent_order_id: null,
      order_type: 'parent',
      status: 'new',
      payment_status: request.paymentMethod === 'external_transfer' ? 'pending' : 'pending',
      subtotal: quote.subtotal,
      discount_amount: quote.discountAmount,
      delivery_cost: quote.deliveryCost,
      total: quote.total,
      currency: 'SYP',
      delivery_speed: request.deliverySpeed,
      delivery_time_slot: request.deliveryTimeSlot || null,
      customer_name: request.customerName,
      customer_phone: request.customerPhone,
      customer_whatsapp: request.customerWhatsapp || null,
      province: request.province,
      address: request.address,
      university_clinic: request.universityClinic || null,
      payment_method: request.paymentMethod,
      payment_reference: request.paymentReference || null,
      discount_code: request.discountCode || null,
      notes: request.notes || null,
      price_snapshot: {
        currency: 'SYP',
        subtotal: quote.subtotal,
        discount: quote.discountAmount,
        delivery: quote.deliveryCost,
        total: quote.total,
        capturedAt: nowIso(),
        ...(req.mobileCheckout ? { deliveryGroups: quote.deliveryGroups } : {}),
        ...(quote.route ? { route: quote.route } : {})
      }
    };
    const { data: parentOrder, error: parentError } = await supabaseAdmin.from('orders').insert(parent).select().single();
    if (parentError) throw parentError;
    parentOrderId = parentOrder.id;
    createdOrderIds.push(parentOrder.id);

    for (const group of quote.merchantQuotes) {
      const childNumber = orderNumber('TDM');
      const child = {
        order_number: childNumber,
        user_id: req.user.id,
        merchant_id: group.merchant.id,
        parent_order_id: parentOrder.id,
        order_type: 'merchant',
        status: 'new',
        payment_status: 'pending',
        subtotal: group.subtotal,
        discount_amount: group.discountAmount,
        delivery_cost: group.delivery.cost,
        total: group.total,
        currency: 'SYP',
        delivery_speed: request.deliverySpeed,
        delivery_time_slot: request.deliveryTimeSlot || null,
        customer_name: request.customerName,
        customer_phone: request.customerPhone,
        customer_whatsapp: request.customerWhatsapp || null,
        province: request.province,
        address: request.address,
        university_clinic: request.universityClinic || null,
        payment_method: request.paymentMethod,
        payment_reference: request.paymentReference || null,
        discount_code: group.discountAmount ? request.discountCode || null : null,
        notes: request.notes || null,
        delivery_rate_snapshot: group.delivery.snapshot,
        price_snapshot: {
          currency: 'SYP',
          subtotal: group.subtotal,
          discount: group.discountAmount,
          delivery: group.delivery.cost,
          total: group.total,
          capturedAt: nowIso(),
          ...(quote.route ? { route: quote.route } : {})
        }
      };
      const { data: childOrder, error: childError } = await supabaseAdmin.from('orders').insert(child).select().single();
      if (childError) throw childError;
      createdOrderIds.push(childOrder.id);
      const entries = group.lines.map((line) => ({
        order_id: childOrder.id,
        product_id: line.product.id,
        product_code: line.product.code,
        product_name: line.product.name,
        quantity: line.quantity,
        price: asNumber(line.product.price),
        original_price: asNumber(line.product.price),
        price_syp: line.unitSyp,
        currency: line.product.currency,
        dollar_rate_snapshot: line.product.dollar_rate_snapshot,
        product_snapshot: safeProductSnapshot(line.product)
      }));
      const { error: itemsError } = await supabaseAdmin.from('order_items').insert(entries);
      if (itemsError) throw itemsError;
      await supabaseAdmin.from('order_status_history').insert({ order_id: childOrder.id, from_status: null, to_status: 'new', changed_by: req.user.id, reason: 'إنشاء الطلب' });
      const itemsText = group.lines.map((line) => `${line.product.name} (×${line.quantity})`).join('، ');
      const merchantMessage = req.mobileCheckout
        ? `تم طلب المنتجات التالية (طلب رقم ${childNumber}): ${itemsText}. سائق تطبيق TopDent سيأتي لاستلام المنتجات من موقعكم خلال 1 إلى 3 أيام، وسيصلكم إشعار قبل توجه السائق إليكم.`
        : `لديك طلب جديد رقم ${childNumber}`;
      await notify(
        group.merchant.user_id,
        'new_order',
        req.mobileCheckout ? 'طلب منتج جديد — استلام عبر سائق TopDent' : 'طلب جديد',
        merchantMessage,
        childOrder.id
      );
    }
    await supabaseAdmin.from('order_status_history').insert({ order_id: parentOrder.id, from_status: null, to_status: 'new', changed_by: req.user.id, reason: 'إنشاء الطلب المجمع' });

    if (quote.discountInfo) {
      const { data: consumed, error } = await supabaseAdmin.rpc('consume_discount_for_user', { discount_uuid: quote.discountInfo.discount.id, customer_uuid: req.user.id, parent_order_uuid: parentOrder.id });
      if (error) throw error;
      if (!consumed) throw new AppError(409, 'تم استنفاد رمز الخصم، أعد المحاولة دون الرمز أو برمز آخر', 'DISCOUNT_LIMIT_REACHED');
      discountConsumed = true;
    }

    if (request.paymentMethod === 'external_transfer') {
      const { error } = await supabaseAdmin.from('external_payments').insert({
        order_id: parentOrder.id, provider: request.paymentProvider, transaction_reference: request.paymentReference,
        amount: quote.total, currency: 'SYP', receipt_url: request.paymentReceiptUrl || null, status: 'pending'
      });
      if (error) throw error;
    }
    const { error: cartError } = await supabaseAdmin.from('cart_items').delete().eq('user_id', req.user.id).in('product_id', quote.lines.map((line) => line.product.id));
    if (cartError) throw cartError;
    await notify(req.user.id, 'order_created', 'تم إنشاء طلبك', `تم إنشاء الطلب رقم ${parentNumber} بنجاح`, parentOrder.id);
    if (req.mobileCheckout) {
      const routeSummary = quote.route
        ? ` | المسافة: ${quote.route.totalDistanceKm} كم | الشحن: ${quote.deliveryCost} ل.س | نقاط الاستلام: ${quote.route.pickupStops.length}`
        : '';
      await notifyPlatformAdmins(
        'طلب كامل جديد مع مسار التوصيل',
        `طلب رقم ${parentNumber} من ${request.customerName} (${quote.lines.length} منتج من ${quote.merchantQuotes.length} شركة) بإجمالي ${quote.total} ل.س${routeSummary}.`,
        parentOrder.id
      );
    }
    await audit(req.user.id, 'order_created', 'order', parentOrder.id, { merchantOrders: quote.merchantQuotes.length, total: quote.total, currency: 'SYP', hasRoute: Boolean(quote.route) });
    res.status(201).json({
      message: 'تم إنشاء الطلب بنجاح',
      orderId: parentOrder.id,
      orderNumber: parentNumber,
      total: quote.total,
      deliveryCost: quote.deliveryCost,
      currency: 'SYP',
      merchantOrderCount: quote.merchantQuotes.length,
      ...(quote.route ? { route: quote.route } : {})
    });
  } catch (error) {
    if (discountConsumed && quote.discountInfo && parentOrderId) await supabaseAdmin.rpc('release_discount_use', { discount_uuid: quote.discountInfo.discount.id, parent_order_uuid: parentOrderId });
    if (createdOrderIds.length) await supabaseAdmin.from('orders').delete().in('id', createdOrderIds);
    for (const line of reserved) await supabaseAdmin.rpc('release_product_stock', { product_uuid: line.product.id, released_quantity: line.quantity });
    throw error;
  }
});

router.post('/', verifyToken, requireRole(['customer']), validate({ body: createOrderSchema }), createOrderHandler);

router.get('/customer/my-orders', verifyToken, asyncHandler(async (req, res) => {
  const { page, limit, from, to } = pageRange(req.query.page, req.query.limit);
  let query = supabaseAdmin.from('orders').select('*, children:orders!parent_order_id(id, order_number, merchant_id, status, payment_status, total, currency, merchant:merchants(company_name))', { count: 'exact' }).eq('user_id', req.user.id).eq('order_type', 'parent');
  if (req.query.status) query = query.eq('status', req.query.status);
  const { data, error, count } = await query.order('created_at', { ascending: false }).range(from, to);
  if (error) throw error;
  res.json({ orders: data || [], pagination: { page, limit, total: count || 0, pages: Math.ceil((count || 0) / limit) } });
}));

router.get('/manager/queue', verifyToken, requireRole(['manager', 'admin']), asyncHandler(async (req, res) => {
  const { page, limit, from, to } = pageRange(req.query.page, req.query.limit);
  let query = supabaseAdmin.from('orders').select('*, customer:users(full_name, phone, province, address), merchant:merchants(company_name), items:order_items(*)', { count: 'exact' }).eq('order_type', 'merchant');
  if (!req.user.hasGlobalScope) query = query.in('merchant_id', req.user.companyIds || []);
  if (req.query.status) query = query.eq('status', req.query.status);
  if (req.query.paymentStatus) query = query.eq('payment_status', req.query.paymentStatus);
  const { data, error, count } = await query.order('created_at', { ascending: false }).range(from, to);
  if (error) throw error;
  res.json({ orders: data || [], pagination: { page, limit, total: count || 0, pages: Math.ceil((count || 0) / limit) } });
}));

router.get('/manager/drivers', verifyToken, requireRole(['manager', 'admin']), asyncHandler(async (req, res) => {
  const { data, error } = await supabaseAdmin
    .from('driver_profiles')
    .select('id, company_id, is_available, user:users(id, full_name, phone, is_active)')
    .eq('is_available', true)
    .eq('user.is_active', true)
    .then((result) => {
      if (result.error) throw result.error;
      const rows = req.user.hasGlobalScope ? (result.data || []) : (result.data || []).filter((driver) => req.user.companyIds?.includes(driver.company_id));
      return { data: rows, error: null };
    });
  if (error) throw error;
  res.json({ drivers: data || [] });
}));

router.get('/driver/assignments', verifyToken, requireAnyPermission(['orders.view', 'orders.confirm_delivery']), asyncHandler(async (req, res) => {
  const { data: driver, error: driverError } = await supabaseAdmin.from('driver_profiles').select('id, vehicle_info, is_available').eq('user_id', req.user.id).maybeSingle();
  if (driverError) throw driverError;
  if (!driver) throw new AppError(404, 'ملف السائق غير موجود', 'DRIVER_NOT_FOUND');
  const { data, error } = await supabaseAdmin.from('orders').select('*, customer:users(full_name, phone, whatsapp, province, address), merchant:merchants(id, user_id, company_name, phone, whatsapp), items:order_items(*)').eq('assigned_driver_id', driver.id).in('status', ['assigned_to_driver', 'in_delivery', 'arrived']).order('created_at', { ascending: false });
  if (error) throw error;
  const driverLocation = driver.vehicle_info?.current_location || null;
  const merchantContacts = new Map((data || []).map((order) => [order.merchant_id, {
    phone: order.merchant?.phone || null,
    whatsapp: order.merchant?.whatsapp || null,
    companyName: order.merchant?.company_name || null
  }]));
  const enriched = (data || []).map((order) => {
    const baseRoute = order.price_snapshot?.route || order.delivery_rate_snapshot?.route || null;
    const route = baseRoute ? {
      ...baseRoute,
      pickupStops: (baseRoute.pickupStops || []).map((stop) => ({ ...stop, ...(merchantContacts.get(stop.merchantId) || {}) }))
    } : null;
    return { ...order, route, driver_location: driverLocation };
  });
  res.json({ orders: enriched, driverLocation, driverAvailable: Boolean(driver.is_available) });
}));

router.get('/:id', verifyToken, validate({ params: idParamsSchema }), asyncHandler(async (req, res) => {
  const order = await getOrderWithRelations(req.params.id);
  await assertOrderAccess(order, req.user);
  const { data: history, error } = await supabaseAdmin.from('order_status_history').select('*, actor:users(full_name, role)').eq('order_id', order.id).order('created_at');
  if (error) throw error;
  res.json({ ...order, history: history || [] });
}));

router.patch('/:id/status', verifyToken, validate({ params: idParamsSchema, body: orderStatusSchema }), asyncHandler(async (req, res) => {
  const order = await getOrderWithRelations(req.params.id);
  await assertOrderAccess(order, req.user);
  if (order.order_type === 'parent' && req.body.status === 'cancelled') {
    const { data: children, error } = await supabaseAdmin.from('orders').select('id, status').eq('parent_order_id', order.id).eq('order_type', 'merchant');
    if (error) throw error;
    const blocked = (children || []).find((child) => !roleCanTransition(req.user.role, child.status, 'cancelled'));
    if (blocked) throw new AppError(409, 'لا يمكن إلغاء الطلب المجمع بعد بدء مرحلة التوصيل أو التحصيل', 'PARENT_CANCELLATION_BLOCKED');
    for (const child of children || []) {
      const childOrder = await getOrderWithRelations(child.id);
      await transitionOrder({ order: childOrder, actor: req.user, toStatus: 'cancelled', reason: req.body.reason || 'إلغاء العميل للطلب المجمع' });
    }
  }
  const updated = await transitionOrder({ order, actor: req.user, toStatus: req.body.status, reason: req.body.reason });
  res.json({ message: 'تم تحديث حالة الطلب', order: updated });
}));

router.post('/:id/assign-driver', verifyToken, requireRole(['manager', 'admin']), validate({ params: idParamsSchema, body: assignDriverSchema }), asyncHandler(async (req, res) => {
  const order = await getOrderWithRelations(req.params.id);
  if (order.order_type !== 'merchant') throw new AppError(400, 'يجب تعيين السائق لطلب شركة فرعي', 'PARENT_ORDER_NOT_DELIVERABLE');
  if (!req.user.hasGlobalScope) assertCompanyScope(req.user, order.merchant_id);
  const { data: driver, error } = await supabaseAdmin.from('driver_profiles').select('*, user:users(id, full_name, is_active)').eq('id', req.body.driverId).maybeSingle();
  if (error) throw error;
  if (!driver?.is_available || !driver.user?.is_active) throw new AppError(409, 'السائق غير متاح', 'DRIVER_UNAVAILABLE');
  if (!req.user.hasGlobalScope && driver.company_id !== order.merchant_id) throw new AppError(403, 'لا يمكن تعيين سائق من شركة أخرى', 'DRIVER_COMPANY_SCOPE_FORBIDDEN');
  const updated = await transitionOrder({ order, actor: req.user, toStatus: 'assigned_to_driver', reason: req.body.note, extra: { assigned_driver_id: driver.id } });
  const { error: assignmentError } = await supabaseAdmin.from('driver_assignments').insert({ order_id: order.id, driver_id: driver.id, assigned_by: req.user.id, notes: req.body.note || null });
  if (assignmentError) throw assignmentError;
  await notify(driver.user.id, 'driver_assignment', 'مهمة توصيل جديدة', `تم تعيين الطلب ${order.order_number} لك`, order.id);
  res.json({ message: 'تم تعيين السائق', order: updated });
}));

async function notifyMerchantsBeforePickup(order, driverUser) {
  const driverName = driverUser?.fullName || driverUser?.full_name || 'سائق TopDent';
  const notifiedUserIds = new Set();
  if (order.merchant?.user_id) {
    notifiedUserIds.add(order.merchant.user_id);
    await notify(
      order.merchant.user_id,
      'driver_en_route_pickup',
      'سائق TopDent في طريقه للاستلام',
      `سائق التطبيق (${driverName}) في طريقه الآن لاستلام منتجات الطلب رقم ${order.order_number} من موقعكم. يرجى تجهيز المنتجات.`,
      order.id
    );
  }
  if (order.parent_order_id) {
    const { data: siblings } = await supabaseAdmin
      .from('orders')
      .select('id, order_number, merchant:merchants(user_id)')
      .eq('parent_order_id', order.parent_order_id)
      .eq('assigned_driver_id', order.assigned_driver_id);
    for (const sibling of siblings || []) {
      if (sibling.merchant?.user_id && !notifiedUserIds.has(sibling.merchant.user_id)) {
        notifiedUserIds.add(sibling.merchant.user_id);
        await notify(
          sibling.merchant.user_id,
          'driver_en_route_pickup',
          'سائق TopDent في طريقه للاستلام',
          `سائق التطبيق (${driverName}) في طريقه الآن لاستلام منتجات الطلب رقم ${sibling.order_number} من موقعكم. يرجى تجهيز المنتجات.`,
          sibling.id
        );
      }
    }
  }
  return notifiedUserIds.size;
}

async function driverTransition(req, res, status, noteAction) {
  const order = await getOrderWithRelations(req.params.id);
  await assertOrderAccess(order, req.user);
  const { data: driver, error: driverError } = await supabaseAdmin.from('driver_profiles').select('id').eq('user_id', req.user.id).maybeSingle();
  if (driverError) throw driverError;
  if (!driver || order.assigned_driver_id !== driver.id) throw new AppError(403, 'فقط السائق المعيّن يمكنه تحديث هذه المهمة', 'DRIVER_ASSIGNMENT_REQUIRED');
  const assignmentUpdate = status === 'in_delivery' ? { accepted_at: nowIso() } : status === 'arrived' ? { arrived_at: nowIso() } : { delivered_at: nowIso(), notes: req.body.note || null, proof_url: req.body.proofUrl || null };
  const { error } = await supabaseAdmin.from('driver_assignments').update(assignmentUpdate).eq('order_id', order.id).eq('active', true);
  if (error) throw error;
  const updated = await transitionOrder({ order, actor: req.user, toStatus: status, reason: req.body.note });
  if (status === 'in_delivery') {
    await notifyMerchantsBeforePickup(order, req.user).catch(() => {});
  }
  await audit(req.user.id, noteAction, 'order', order.id, { proofUrl: req.body.proofUrl || null });
  res.json({ message: 'تم تحديث مهمة التوصيل', order: updated });
}

router.post('/:id/driver/notify-pickup', verifyToken, requirePermission('orders.confirm_delivery'), validate({ params: idParamsSchema }), asyncHandler(async (req, res) => {
  const order = await getOrderWithRelations(req.params.id);
  await assertOrderAccess(order, req.user);
  const { data: driver, error: driverError } = await supabaseAdmin.from('driver_profiles').select('id').eq('user_id', req.user.id).maybeSingle();
  if (driverError) throw driverError;
  if (!driver || order.assigned_driver_id !== driver.id) throw new AppError(403, 'فقط السائق المعيّن يمكنه إرسال إشعار التوجه', 'DRIVER_ASSIGNMENT_REQUIRED');
  const recipients = await notifyMerchantsBeforePickup(order, req.user);
  await audit(req.user.id, 'driver_pickup_notified', 'order', order.id, { recipients });
  res.json({ message: 'تم إرسال إشعار للشركة بتوجه السائق للاستلام', recipients });
}));

router.post('/:id/driver/message-merchant', verifyToken, requirePermission('orders.confirm_delivery'), validate({ params: idParamsSchema, body: driverMerchantMessageSchema }), asyncHandler(async (req, res) => {
  const order = await getOrderWithRelations(req.params.id);
  await assertOrderAccess(order, req.user);
  const { data: driver, error: driverError } = await supabaseAdmin.from('driver_profiles').select('id').eq('user_id', req.user.id).maybeSingle();
  if (driverError) throw driverError;
  if (!driver || order.assigned_driver_id !== driver.id) throw new AppError(403, 'فقط السائق المعيّن يمكنه مراسلة الشركة', 'DRIVER_ASSIGNMENT_REQUIRED');
  const recipients = new Set();
  const addRecipient = (merchant) => { if (merchant?.user_id) recipients.add(merchant.user_id); };
  addRecipient(order.merchant);
  if (order.parent_order_id) {
    const { data: siblings, error: siblingError } = await supabaseAdmin.from('orders').select('merchant:merchants(user_id)').eq('parent_order_id', order.parent_order_id).eq('assigned_driver_id', driver.id);
    if (siblingError) throw siblingError;
    (siblings || []).forEach((row) => addRecipient(row.merchant));
  }
  for (const userId of recipients) await notify(userId, 'driver_message', `رسالة من السائق بخصوص الطلب ${order.order_number}`, req.body.message, order.id);
  await audit(req.user.id, 'driver_message_to_merchants', 'order', order.id, { recipients: recipients.size });
  res.json({ message: 'تم إرسال الرسالة إلى الشركات', recipients: recipients.size });
}));

router.post('/:id/driver/accept', verifyToken, requirePermission('orders.confirm_delivery'), validate({ params: idParamsSchema, body: driverProofSchema }), asyncHandler((req, res) => driverTransition(req, res, 'in_delivery', 'driver_assignment_accepted')));
router.post('/:id/driver/arrive', verifyToken, requirePermission('orders.confirm_delivery'), validate({ params: idParamsSchema, body: driverProofSchema }), asyncHandler((req, res) => driverTransition(req, res, 'arrived', 'driver_arrived')));
router.post('/:id/driver/deliver', verifyToken, requirePermission('orders.confirm_delivery'), validate({ params: idParamsSchema, body: driverProofSchema }), asyncHandler((req, res) => driverTransition(req, res, 'delivered', 'driver_delivered')));

router.post('/:id/driver/cash-collected', verifyToken, requirePermission('orders.confirm_payment'), validate({ params: idParamsSchema, body: moneyReceiptSchema }), asyncHandler(async (req, res) => {
  const order = await getOrderWithRelations(req.params.id);
  await assertOrderAccess(order, req.user);
  const updated = await transitionOrder({ order, actor: req.user, toStatus: 'awaiting_payment', reason: req.body.notes });
  const { error } = await supabaseAdmin.from('money_receipts').insert({ order_id: order.id, received_by: req.user.id, recipient_name: req.body.recipientName, amount: req.body.amount, currency: req.body.currency, notes: req.body.notes || null, proof_url: req.body.proofUrl || null });
  if (error) throw error;
  res.json({ message: 'تم تسجيل استلام الأموال بانتظار تأكيد الإدارة', order: updated });
}));

router.post('/:id/receipt', verifyToken, requireRole(['manager', 'admin']), validate({ params: idParamsSchema, body: moneyReceiptSchema }), asyncHandler(async (req, res) => {
  const order = await getOrderWithRelations(req.params.id);
  if (order.order_type !== 'merchant') throw new AppError(400, 'يجب تسجيل الإيصال على طلب شركة فرعي', 'PARENT_ORDER_NOT_RECEIVABLE');
  if (!req.user.hasGlobalScope) assertCompanyScope(req.user, order.merchant_id);
  const updated = await transitionOrder({ order, actor: req.user, toStatus: 'payment_received', reason: req.body.notes, extra: { payment_status: 'received' } });
  const { error } = await supabaseAdmin.from('money_receipts').insert({ order_id: order.id, received_by: req.user.id, recipient_name: req.body.recipientName, amount: req.body.amount, currency: req.body.currency, notes: req.body.notes || null, proof_url: req.body.proofUrl || null });
  if (error) throw error;
  res.json({ message: 'تم تأكيد استلام الأموال', order: updated });
}));

export default router;
