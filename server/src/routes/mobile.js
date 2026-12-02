import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { verifyToken, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler, audit, pageRange } from '../lib/http.js';
import { publicMobileProduct } from '../lib/mobileCommerce.js';
import { canAccessCompany } from '../services/permissionService.js';
import { createProductSchema, createOrderSchema, idParamsSchema, orderQuoteSchema, productQuerySchema } from '../validation/schemas.js';
import { buildQuote, createOrderHandler } from './orders.js';

const router = express.Router();
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
const PRODUCT_SELECT = '*, merchant:merchants!inner(id, user_id, company_name, is_personal_seller, is_active, is_approved), images:product_images(image_url, is_primary)';

router.get('/products', validate({ query: productQuerySchema }), asyncHandler(async (req, res) => {
  const { page, limit, from, to } = pageRange(req.query.page, req.query.limit);
  const { category, condition, search, merchantId, sortBy } = req.query;
  let query = supabaseAdmin.from('products').select(PRODUCT_SELECT, { count: 'exact' }).eq('is_active', true).eq('is_approved', true).eq('status', 'approved').eq('merchant.is_active', true).eq('merchant.is_approved', true);
  if (category) query = query.eq('category', category);
  if (condition) query = query.eq('condition', condition);
  if (merchantId) query = query.eq('merchant_id', merchantId);
  if (search) {
    const escaped = search.replace(/[,().%_*\\]/g, ' ').trim();
    if (escaped) query = query.or(`name.ilike.%${escaped}%,name_en.ilike.%${escaped}%,manufacturer.ilike.%${escaped}%`);
  }
  query = sortBy === 'price_asc' || sortBy === 'cheapest' ? query.order('price_syp', { ascending: true }) : sortBy === 'price_desc' || sortBy === 'expensive' ? query.order('price_syp', { ascending: false }) : query.order('created_at', { ascending: sortBy === 'oldest' });
  const { data, error, count } = await query.order('id').range(from, to);
  if (error) throw error;
  res.json({ products: (data || []).map(publicMobileProduct), hasMore: page * limit < (count || 0), pagination: { page, limit, total: count || 0 } });
}));
router.get('/products/:id', validate({ params: idParamsSchema }), asyncHandler(async (req, res) => {
  const { data, error } = await supabaseAdmin.from('products').select(PRODUCT_SELECT).eq('id', req.params.id).eq('is_active', true).eq('is_approved', true).eq('status', 'approved').eq('merchant.is_active', true).eq('merchant.is_approved', true).maybeSingle();
  if (error) throw error;
  if (!data) throw new AppError(404, 'المنتج غير متاح', 'PRODUCT_NOT_FOUND');
  res.json(publicMobileProduct(data));
}));
router.get('/cart', verifyToken, asyncHandler(async (req, res) => {
  const { data, error } = await supabaseAdmin.from('cart_items').select(`id, product_id, quantity, product:products(${PRODUCT_SELECT})`).eq('user_id', req.user.id).order('created_at', { ascending: false });
  if (error) throw error;
  res.json({ items: (data || []).map((item) => ({
    id: item.id, product_id: item.product_id, quantity: item.quantity, product: publicMobileProduct(item.product),
    available: Boolean(item.product?.is_active && item.product.is_approved && item.product.status === 'approved' && item.product.merchant?.is_active && item.product.merchant?.is_approved && item.product.stock_quantity >= item.quantity)
  })) });
}));
router.get('/favorites', verifyToken, asyncHandler(async (req, res) => {
  const { data, error } = await supabaseAdmin.from('favorites').select(`product:products(${PRODUCT_SELECT})`).eq('user_id', req.user.id).order('created_at', { ascending: false });
  if (error) throw error;
  res.json({ products: (data || []).filter((entry) => entry.product?.is_active && entry.product.is_approved && entry.product.status === 'approved').map((entry) => publicMobileProduct(entry.product)) });
}));
router.get('/dashboard', verifyToken, requireRole(['customer']), validate({ query: productQuerySchema }), asyncHandler(async (req, res) => {
  const { page, limit, from, to } = pageRange(req.query.page, req.query.limit);
  const [{ data: merchants, error: merchantError }, { data: orders, error: orderError }] = await Promise.all([
    supabaseAdmin.from('merchants').select('id').eq('user_id', req.user.id),
    supabaseAdmin.from('orders').select('id, order_number, status, total, currency, created_at').eq('user_id', req.user.id).eq('order_type', 'parent').order('created_at', { ascending: false }).order('id').range(from, to)
  ]);
  if (merchantError || orderError) throw merchantError || orderError;
  let products = [];
  if (merchants?.length) {
    const result = await supabaseAdmin.from('products').select('id, name, price, currency, status, rejection_reason, created_at').in('merchant_id', merchants.map((m) => m.id)).order('created_at', { ascending: false }).order('id').range(from, to);
    if (result.error) throw result.error;
    products = result.data || [];
  }
  res.json({ products, orders: orders || [], page, hasMore: products.length === limit || orders?.length === limit });
}));
async function ownedListing(id, actor) {
  const { data, error } = await supabaseAdmin.from('products').select(PRODUCT_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new AppError(404, 'المنتج غير موجود', 'PRODUCT_NOT_FOUND');
  const ownsPersonal = data.merchant?.user_id === actor.id;
  const ownsCompany = actor.permissions?.includes('products.update') && canAccessCompany(actor, data.merchant_id);
  if (!ownsPersonal && !ownsCompany) throw new AppError(403, 'يمكنك تعديل منتجاتك فقط', 'PRODUCT_OWNERSHIP_REQUIRED');
  return data;
}
router.get('/listings/:id', verifyToken, validate({ params: idParamsSchema }), asyncHandler(async (req, res) => {
  const product = await ownedListing(req.params.id, req.user);
  const { merchant, ...owned } = product;
  res.json(owned);
}));
router.put('/listings/:id', verifyToken, validate({ params: idParamsSchema, body: createProductSchema }), asyncHandler(async (req, res) => {
  const product = await ownedListing(req.params.id, req.user);
  const body = req.body;
  const previousUrls = new Set((product.images || []).map((i) => i.image_url));
  // Existing images may be reused only from this exact listing. New image
  // ownership is checked before any product or image mutation.
  const newUrls = body.images.filter((url) => !previousUrls.has(url));
  if (new Set(body.images).size !== body.images.length) throw new AppError(400, 'لا تكرر صور المنتج', 'DUPLICATE_IMAGES');
  if (newUrls.length) {
    const { data: assets, error } = await supabaseAdmin.from('media_assets').select('public_url').in('public_url', newUrls).eq('owner_id', req.user.id);
    if (error) throw error;
    if (assets.length !== newUrls.length) throw new AppError(400, 'استخدم صوراً مرفوعة من حسابك فقط', 'IMAGE_OWNERSHIP_REQUIRED');
  }
  // One database transaction prevents half-updated listings on image failures.
  const { data, error } = await supabaseAdmin.rpc('mobile_update_listing', {
    product_uuid: product.id, actor_uuid: req.user.id, expected_updated_at: product.updated_at,
    changes: body
  });
  if (error?.message?.includes('mobile_update_listing')) throw new AppError(503, 'خدمة تعديل المنتجات تحتاج تحديث الخادم. لم تتغير بيانات المنتج.', 'MOBILE_MIGRATION_REQUIRED');
  if (error) throw error;
  if (!data) throw new AppError(409, 'تغير المنتج في جلسة أخرى. أعد تحميله قبل الحفظ.', 'LISTING_CONFLICT');
  await audit(req.user.id, 'mobile_listing_resubmitted', 'product', product.id);
  res.json({ message: 'تم تحديث المنتج وإرساله للمراجعة', status: 'pending' });
}));
router.post('/orders/quote', verifyToken, requireRole(['customer']), validate({ body: orderQuoteSchema }), asyncHandler(async (req, res) => {
  const quote = await buildQuote({ ...req.body, userId: req.user.id, mobileCheckout: true });
  res.json({ currency: 'SYP', subtotal: quote.subtotal, discountAmount: quote.discountAmount, deliveryCost: quote.deliveryCost, total: quote.total, deliveryGroups: quote.deliveryGroups });
}));
router.post('/orders', verifyToken, requireRole(['customer']), validate({ body: createOrderSchema }), (req, res, next) => {
  req.mobileCheckout = true;
  return createOrderHandler(req, res, next);
});
export default router;
