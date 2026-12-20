// Pure Android client rules, also exercised by node:test without a device.
const ADMIN_ROLES = ['platform_owner', 'platform_admin'];
const COMPANY_ROLES = ['company_manager', 'company_admin'];
const DRIVER_ROLES = ['platform_driver', 'company_driver'];
function accessFor(user) {
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const admin = Boolean(user && (user.isPlatformOwner || ADMIN_ROLES.some((r) => roles.includes(r)) || user.role === 'admin'));
  const company = Boolean(user && (COMPANY_ROLES.some((r) => roles.includes(r)) || ['merchant', 'manager'].includes(user.role)));
  const driver = Boolean(user && !admin && !company && (DRIVER_ROLES.some((r) => roles.includes(r)) || user.role === 'driver'));
  return { admin, company, driver, operations: admin || company || driver };
}
function numberInput(value) {
  return Number(String(value ?? '').trim().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g, '.').replace(/[٬,]/g, ''));
}
function formatNumber(value, options) {
  const number = Number(value ?? 0);
  return new Intl.NumberFormat('en-US', options).format(Number.isFinite(number) ? number : 0);
}
function mapboxLocationDetails(feature, lat, lng) {
  const context = Array.isArray(feature?.context) ? feature.context : [];
  const contextText = (types) => {
    for (const type of types) {
      const match = context.find((item) => item?.id === type || item?.id?.startsWith(`${type}.`));
      if (match?.text) return match.text;
    }
    return null;
  };
  const placeTypes = Array.isArray(feature?.place_type) ? feature.place_type : [];
  const rootText = feature?.text || null;
  return {
    address: feature?.place_name || `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`,
    province: contextText(['region', 'place']) || (placeTypes.includes('region') || placeTypes.includes('place') ? rootText : null),
    area: contextText(['locality', 'district', 'neighborhood', 'postcode']) || (placeTypes.some((type) => ['locality', 'district', 'neighborhood'].includes(type)) ? rootText : null)
  };
}
function listingPayload(form, images) {
  const pickupLocation = form.pickupLocation && Number.isFinite(Number(form.pickupLocation.lat)) && Number.isFinite(Number(form.pickupLocation.lng))
    ? { lat: Number(form.pickupLocation.lat), lng: Number(form.pickupLocation.lng), address: form.pickupLocation.address || null, province: form.pickupLocation.province || form.sellerProvince || null }
    : undefined;
  return {
    name: form.name.trim(), nameEn: form.nameEn.trim() || null,
    category: form.category, description: form.description.trim(),
    condition: form.condition, price: numberInput(form.price), currency: form.currency,
    stockQuantity: numberInput(form.stockQuantity), manufacturer: form.manufacturer.trim() || null,
    countryOfOrigin: form.countryOfOrigin.trim() || null,
    sellerProvince: form.sellerProvince || pickupLocation?.province || null, sellerUniversity: form.sellerUniversity.trim() || null,
    deliveryInsideProvince: form.deliveryInsideProvince,
    deliveryOutsideProvince: form.deliveryOutsideProvince,
    deliveryProvider: 'platform',
    usageDurationMonths: form.condition === 'used' ? numberInput(form.usageDurationMonths) : null,
    defects: form.defects.trim() || null, sellerDeclaration: form.sellerDeclaration,
    platformFeeAccepted: form.platformFeeAccepted, images,
    ...(pickupLocation ? { pickupLocation } : {}),
    // Contact data is private operational metadata, never rendered in buyer screens.
    metadata: {
      ...(form.metadata || {}),
      ...(pickupLocation ? { pickup_location: pickupLocation } : {}),
      seller_contact: {
        name: form.sellerName.trim(), phone: form.sellerPhone.trim(), whatsapp: form.sellerWhatsapp.trim()
      }
    }
  };
}
function validateListing(form, imageCount) {
  if (form.name.trim().length < 2) return 'أدخل اسم المنتج (حرفان على الأقل).';
  if (!form.nameEn.trim() || !form.manufacturer.trim() || !form.countryOfOrigin.trim()) return 'أدخل الاسم الأجنبي والشركة المصنعة وبلد المنشأ.';
  if (!form.defects.trim()) return 'اذكر العيوب أو اكتب لا يوجد.';
  if (!form.category) return 'اختر تصنيف المنتج.';
  if (!Number.isFinite(numberInput(form.price)) || numberInput(form.price) <= 0) return 'أدخل سعراً صحيحاً أكبر من صفر.';
  if (!['SYP', 'USD'].includes(form.currency)) return 'اختر العملة.';
  if (!Number.isInteger(numberInput(form.stockQuantity)) || numberInput(form.stockQuantity) < 1 || numberInput(form.stockQuantity) > 1000000) return 'أدخل عدد قطع صحيحاً من 1 إلى مليون.';
  if (form.description.trim().length < 10) return 'الوصف يجب ألا يقل عن 10 محارف.';
  if (!form.sellerProvince && !form.pickupLocation?.province) return 'حدد موقع المنتج على الخريطة لاستخراج المحافظة تلقائياً.';
  if (!form.sellerName.trim() || !/^\+?\d{7,25}$/.test(form.sellerPhone.trim())) return 'أدخل اسمك ورقم هاتف صالحاً.';
  if (imageCount < 2 || imageCount > 10) return 'اختر من صورتين إلى عشر صور.';
  if (form.condition === 'used') {
    if (form.usageDurationMonths === '' || !Number.isInteger(numberInput(form.usageDurationMonths)) || numberInput(form.usageDurationMonths) < 0 || numberInput(form.usageDurationMonths) > 1200) return 'أدخل مدة استخدام صحيحة بالأشهر.';
    if (!form.defects.trim()) return 'اذكر العيوب أو اكتب لا يوجد.';
    if (!form.sellerDeclaration || !form.platformFeeAccepted) return 'وافق على إقرار حالة المنتج وشروط المنصة.';
  }
  return '';
}
function imageUrls(product) {
  const resolve = (v) => {
    if (!v) return [];
    if (typeof v === 'string') {
      try { return resolve(JSON.parse(v)); } catch { return /^https?:\/\//i.test(v.trim()) ? [v.trim()] : []; }
    }
    if (Array.isArray(v)) return [...v].sort((a, b) => Number(Boolean(b?.is_primary)) - Number(Boolean(a?.is_primary))).flatMap(resolve);
    return typeof v === 'object' ? resolve(v.image_url || v.imageUrl || v.url || v.src) : [];
  };
  return [...new Set(resolve(product?.images).concat(resolve(product?.image_urls), resolve(product?.image_url)))];
}
function totalsByCurrency(items) {
  return items.reduce((totals, item) => {
    const currency = item.currency || item.product?.currency || 'SYP';
    totals[currency] = (totals[currency] || 0) + Number(item.unit_price ?? item.product?.price ?? 0) * Number(item.quantity);
    return totals;
  }, {});
}
function orderBucket(status) {
  if (['completed', 'delivered', 'final_review'].includes(status)) return 'completed';
  if (['preparing', 'ready_for_delivery', 'assigned_to_driver', 'in_delivery', 'arrived', 'approved'].includes(status)) return 'delivery';
  if (['cancelled', 'rejected', 'returned'].includes(status)) return 'closed';
  return 'pending';
}
module.exports = { accessFor, numberInput, formatNumber, mapboxLocationDetails, listingPayload, validateListing, imageUrls, totalsByCurrency, orderBucket };
