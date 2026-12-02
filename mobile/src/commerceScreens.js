import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors as C } from './theme';
import { imageUrls, totalsByCurrency } from './domain.cjs';
import { ProvinceSelect, TopBar } from './ui';
import { BrandMark } from './brand';

const money = (value, currency = 'SYP') => `${Number(value ?? 0).toLocaleString('ar-SY')} ${currency === 'USD' ? '$' : 'ل.س'}`;
function Btn({ title, onPress, disabled, secondary = false }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.btn, secondary && s.secondary, disabled && s.disabled]}><Text style={[s.btnText, secondary && s.secondaryText]}>{title}</Text></Pressable>;
}
function Field({ label, value, onChangeText, multiline = false, keyboardType = 'default', onSubmitEditing }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} multiline={multiline} keyboardType={keyboardType} onSubmitEditing={onSubmitEditing} returnKeyType={onSubmitEditing ? 'search' : 'default'} style={[s.input, multiline && s.multiline]} /></View>;
}
function Chip({ title, active, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[s.chip, active && s.active]}><Text style={s.text}>{title}</Text></Pressable>;
}
export function ProductCard({ product, onPress }) {
  const image = imageUrls(product)[0];
  return <Pressable testID={`product-${product.id}`} accessibilityRole="button" accessibilityLabel={product.name} onPress={onPress} style={s.productCard}>
    <View style={s.makerRow}>
      {product.manufacturer_logo_url ? <Image source={{ uri: product.manufacturer_logo_url }} style={s.makerLogo} /> : <Ionicons name="ribbon-outline" size={16} color={C.primary} />}
      <Text numberOfLines={1} style={s.maker}>{product.manufacturer || 'TopDent'}</Text>
    </View>
    <View style={s.square}>{image ? <Image source={{ uri: image }} style={s.productImage} /> : <BrandMark size={52} light />}</View>
    <Text numberOfLines={2} style={s.productName}>{product.name}</Text>
    <Text style={s.price}>{money(product.price, product.currency)}</Text>
    <Text style={s.muted}>{product.stock_quantity > 0 ? `${product.stock_quantity} قطعة متوفرة` : 'نفد المخزون'}</Text>
  </Pressable>;
}
export function CommerceProducts({ navigation }) {
  const [products, setProducts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ search: '', merchantId: '', category: '', condition: '', sortBy: 'newest', page: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const generation = useRef(0);
  const set = (key, value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true); setError('');
    try {
      const query = new URLSearchParams(Object.entries({ ...filters, limit: 24 }).filter(([, v]) => v !== ''));
      const result = await api.get(`/mobile/products?${query}`);
      if (request !== generation.current) return;
      setProducts((current) => filters.page === 1 ? result.products || [] : [...current, ...(result.products || [])].filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i));
      setHasMore(result.hasMore === true);
    } catch (e) { if (request === generation.current) setError(errorText(e)); } finally { if (request === generation.current) setLoading(false); }
  }, [filters]);
  useEffect(() => { load(); return () => { generation.current += 1; }; }, [load]);
  useEffect(() => {
    Promise.all([api.get('/catalog/companies'), api.get('/catalog/categories')]).then(([c, cat]) => {
      setCompanies((c.companies || []).filter((company) => !company.is_personal_seller)); setCategories(cat.categories || []);
    }).catch(() => {});
  }, []);
  const submitSearch = () => set('search', search.trim());
  return <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
    <TopBar navigation={navigation} /><Text style={s.title}>المنتجات</Text>
    <View style={s.searchRow}><View style={s.flex}><Field label="البحث عن منتج" value={search} onChangeText={setSearch} onSubmitEditing={submitSearch} /></View><Btn title="بحث" onPress={submitSearch} /></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.horizontal}>
      <Chip title="كل الشركات" active={!filters.merchantId} onPress={() => set('merchantId', '')} />
      {companies.map((c) => <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`منتجات ${c.company_name}`} onPress={() => set('merchantId', c.id)} style={[s.company, filters.merchantId === c.id && s.active]}>
        {c.logo_url ? <Image source={{ uri: c.logo_url }} style={s.companyLogo} /> : <Ionicons name="business-outline" size={26} color={C.primary} />}
        <Text numberOfLines={2} style={s.companyName}>{c.company_name}</Text>
      </Pressable>)}
    </ScrollView>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.horizontal}>
      <Chip title="كل التصنيفات" active={!filters.category} onPress={() => set('category', '')} />
      {categories.map((c) => <Chip key={c.id} title={c.name} active={filters.category === c.name} onPress={() => set('category', c.name)} />)}
    </ScrollView>
    <View style={s.row}>{[['', 'الكل'], ['new', 'جديد'], ['used', 'مستعمل']].map(([v, label]) => <Chip key={v} title={label} active={filters.condition === v} onPress={() => set('condition', v)} />)}</View>
    <View style={s.row}>{[['newest', 'الأحدث'], ['price_asc', 'الأرخص'], ['price_desc', 'الأغلى']].map(([v, label]) => <Chip key={v} title={label} active={filters.sortBy === v} onPress={() => set('sortBy', v)} />)}</View>
    {error ? <><Text style={s.error}>{error}</Text><Btn title="إعادة المحاولة" secondary onPress={load} /></> : null}
    <View style={s.grid}>{products.map((p) => <ProductCard key={p.id} product={p} onPress={() => navigation.navigate('Product', { id: p.id })} />)}</View>
    {loading && <Text style={s.muted}>جارٍ تحميل المنتجات…</Text>}
    {!loading && !error && !products.length && <Text style={s.empty}>لا توجد منتجات مطابقة. جرّب بحثاً أو شركة أخرى.</Text>}
    {hasMore && <Btn title="عرض المزيد" disabled={loading} secondary onPress={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} />}
  </ScrollView>;
}

export function CommerceProduct({ route, navigation }) {
  const id = route.params.id;
  const [product, setProduct] = useState(null);
  const [error, setError] = useState('');
  const [qty, setQty] = useState(1);
  const [favorite, setFavorite] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState('');
  const [busy, setBusy] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const load = useCallback(() => {
    setError(''); setProduct(null); setQty(1); setImageIndex(0);
    api.get(`/mobile/products/${id}`).then(setProduct).catch((e) => setError(errorText(e)));
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const authAction = async (action) => {
    try { await action(); } catch (e) { Alert.alert('تعذر تنفيذ الطلب', errorText(e), [{ text: 'حسناً' }, ...(e.code === 'AUTH_REQUIRED' || e.code === 'INVALID_TOKEN' ? [{ text: 'تسجيل الدخول', onPress: () => navigation.navigate('Auth') }] : [])]); }
  };
  const add = () => authAction(async () => {
    if (busy) return;
    setBusy(true);
    try { await api.post('/cart/items', { productId: id, quantity: qty }); Alert.alert('تمت الإضافة', 'أضيف المنتج إلى السلة'); } finally { setBusy(false); }
  });
  const sendReport = async () => {
    if (report.trim().length < 2 || reportBusy) return;
    setReportBusy(true);
    try {
      await api.post(`/products/${id}/report`, { reason: report.trim() });
      setReport(''); setReportOpen(false); Alert.alert('تم الإرسال', 'استلم فريق TopDent بلاغك.');
    } catch (e) { Alert.alert('تعذر إرسال البلاغ', errorText(e)); } finally { setReportBusy(false); }
  };
  if (!product) return <View style={s.content}><Text style={error ? s.error : s.muted}>{error || 'جارٍ تحميل المنتج…'}</Text>{error && <Btn title="إعادة المحاولة" onPress={load} />}</View>;
  const images = imageUrls(product);
  const stock = Math.min(999, Number(product.stock_quantity || 0));
  return <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={s.gallery}>
      {images.length && width ? <ScrollView key={`${id}-${width}`} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setImageIndex(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {images.map((uri) => <Image key={uri} source={{ uri }} style={[s.heroImage, { width }]} />)}
      </ScrollView> : <View style={s.placeholder}><BrandMark size={80} light /></View>}
    </View>
    {images.length > 1 && <Text style={s.imageCounter}>{Math.min(imageIndex + 1, images.length)} / {images.length} · اسحب لتقليب الصور</Text>}
    <Text style={s.title}>{product.name}</Text>
    {product.name_en ? <Text style={s.nameEn}>{product.name_en}</Text> : null}
    <Text style={s.bigPrice}>{money(product.price, product.currency)}</Text>
    <View style={s.card}>
      {[
        ['الحالة', product.condition === 'used' ? 'مستعمل' : 'جديد'],
        ['المحافظة', product.seller_province || product.province],
        ['الشركة المصنعة', product.manufacturer], ['بلد المنشأ', product.country_of_origin],
        ['الشركة العارضة', product.listing_company], ['رمز المنتج', product.code],
        ['عدد القطع', product.stock_quantity], ['مدة الاستخدام بالأشهر', product.usage_duration_months],
        ['الجامعة', product.seller_university], ['العيوب', product.defects]
      ].filter(([, value]) => value !== null && value !== undefined && value !== '').map(([label, value]) => <Text key={label} style={s.detail}><Text style={s.label}>{label}: </Text>{String(value)}</Text>)}
    </View>
    <Text style={s.section}>تفاصيل المنتج</Text><Text style={s.body}>{product.description || 'لا يوجد وصف إضافي.'}</Text>
    {[
      ['المواصفات', product.specifications], ['الضمان', product.warranty_details], ['الملحقات', product.accessories],
      ['الصيانة', product.maintenance_details], ['تاريخ الانتهاء', product.expiration_date]
    ].filter(([, value]) => value).map(([label, value]) => <View key={label}><Text style={s.section}>{label}</Text><Text style={s.body}>{String(value)}</Text></View>)}
    <View style={s.row}>
      <Pressable accessibilityRole="button" accessibilityLabel="أضف للمفضلة" onPress={() => authAction(async () => { await api[favorite ? 'delete' : 'post'](`/favorites/${id}`); setFavorite(!favorite); })} style={s.icon}><Ionicons name={favorite ? 'heart' : 'heart-outline'} size={24} color={C.primary} /></Pressable>
      <Pressable testID="product-report" accessibilityRole="button" accessibilityLabel="إبلاغ عن عيب أو مشكلة" onPress={() => setReportOpen(true)} style={s.icon}><Ionicons name="flag-outline" size={22} color={C.muted} /></Pressable>
      <Btn title="−" secondary disabled={qty <= 1} onPress={() => setQty((q) => q - 1)} />
      <Text style={s.quantity}>{qty}</Text>
      <Btn title="+" secondary disabled={qty >= stock} onPress={() => setQty((q) => q + 1)} />
    </View>
    <Btn title={busy ? 'جارٍ الإضافة…' : stock < 1 ? 'غير متوفر حالياً' : 'أضف إلى السلة'} onPress={add} disabled={busy || stock < 1} />
    <Modal transparent visible={reportOpen} animationType="slide" onRequestClose={() => setReportOpen(false)}>
      <View style={s.overlay}><View style={s.sheet}><Text style={s.section}>إبلاغ عن مشكلة</Text><Field label="وصف المشكلة" value={report} onChangeText={setReport} multiline /><Btn title={reportBusy ? 'جارٍ الإرسال…' : 'إرسال البلاغ'} onPress={sendReport} disabled={reportBusy || report.trim().length < 2} /><Btn title="إلغاء" secondary onPress={() => setReportOpen(false)} /></View></View>
    </Modal>
  </ScrollView>;
}
export function CommerceCart({ navigation }) {
  const [cart, setCart] = useState({ items: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [province, setProvince] = useState('');
  const [speed, setSpeed] = useState('normal');
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const quoteGeneration = useRef(0);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setCart(await api.get('/mobile/cart')); } catch (e) { setError(errorText(e)); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => {
    let active = true;
    const generation = ++quoteGeneration.current;
    setQuote(null); setQuoteError('');
    if (!province || !cart.items?.length) return;
    api.post('/mobile/orders/quote', {
      items: cart.items.map((i) => ({ productId: i.product_id, quantity: i.quantity })),
      province, deliverySpeed: speed
    }).then((q) => { if (active && generation === quoteGeneration.current) setQuote(q); })
      .catch((e) => { if (active && generation === quoteGeneration.current) setQuoteError(errorText(e)); });
    return () => { active = false; };
  }, [cart, province, speed]);
  const change = async (item, delta) => {
    if (busy) return;
    setBusy(true);
    try {
      const quantity = item.quantity + delta;
      if (quantity < 1) await api.delete(`/cart/${item.id}`); else await api.patch(`/cart/${item.id}`, { quantity });
      await load();
    } catch (e) { Alert.alert('تعذر تحديث السلة', errorText(e)); } finally { setBusy(false); }
  };
  const items = cart.items || [];
  const renderItem = (item) => <View key={item.id} style={s.card}>
    <Text style={s.productName}>{item.product?.name || 'منتج غير متاح'}</Text>
    <Text style={s.price}>{money(item.product?.price, item.product?.currency)}</Text>
    {item.available === false && <Text style={s.error}>الكمية أو المنتج غير متاح. عدّل السلة للمتابعة.</Text>}
    <View style={s.row}><Btn title="−" disabled={busy} secondary onPress={() => change(item, -1)} /><Text style={s.quantity}>{item.quantity}</Text><Btn title="+" disabled={busy || item.quantity >= Math.min(999, Number(item.product?.stock_quantity || 0))} secondary onPress={() => change(item, 1)} /><Btn title="حذف" disabled={busy} secondary onPress={() => change(item, -item.quantity)} /></View>
  </View>;
  return <ScrollView style={s.screen} contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
    <TopBar navigation={navigation} /><Text style={s.title}>سلة الشراء</Text>
    {error && <><Text style={s.error}>{error}</Text><Btn title="تسجيل الدخول" onPress={() => navigation.navigate('Auth')} /></>}
    {items.length > 0 && <>
      <ProvinceSelect value={province} onChange={(v) => { quoteGeneration.current += 1; setQuote(null); setProvince(v); }} />
      <View style={s.row}>{[['normal', 'عادي'], ['urgent', 'سريع'], ['very_urgent', 'فوري']].map(([v, label]) => <Chip key={v} title={label} active={v === speed} onPress={() => { quoteGeneration.current += 1; setQuote(null); setSpeed(v); }} />)}</View>
    </>}
    {quote?.deliveryGroups ? quote.deliveryGroups.map((group, i) => <View key={group.id} style={s.card}>
      <Text style={s.label}>شحنة {i + 1} · {group.speedLabel} · أجور مشتركة {money(group.deliveryCost)}</Text>
      {group.items.map((line) => items.find((item) => item.product_id === line.productId)).filter(Boolean).map(renderItem)}
    </View>) : items.map(renderItem)}
    {quoteError ? <Text style={s.error}>{quoteError}</Text> : null}
    {!loading && !items.length && !error && <Text style={s.empty}>سلتك فارغة. أضف المنتجات لتبدأ طلبك.</Text>}
    {items.length > 0 && <View style={s.card}>
      {Object.entries(totalsByCurrency(items)).map(([currency, total]) => <Text key={currency} style={s.price}>قيمة المنتجات: {money(total, currency)}</Text>)}
      <Text style={s.body}>التوصيل إلزامي وتديره TopDent. تُجمع المنتجات ذات أجور التوصيل وسرعة التسليم المشتركة في مراجعة الشراء بعد تحديد المحافظة.</Text>
      {quote && <Text style={s.price}>التوصيل: {money(quote.deliveryCost)}</Text>}
      <Btn title="متابعة الشراء" disabled={busy || loading || items.some((i) => i.available === false)} onPress={() => navigation.navigate('Checkout', { province, speed })} />
    </View>}
  </ScrollView>;
}
const initialCheckout = { customerName: '', customerPhone: '', customerWhatsapp: '', province: '', area: '', address: '', universityClinic: '', deliverySpeed: 'normal', deliveryTimeSlot: '', paymentMethod: 'cash_on_delivery', paymentProvider: '', paymentReference: '', discountCode: '', notes: '', acceptsReturnPolicy: false };
export function CommerceCheckout({ navigation, route }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(initialCheckout);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const quoteGeneration = useRef(0);
  const sending = useRef(false);
  const set = (key, value) => {
    if (['province', 'deliverySpeed', 'discountCode'].includes(key)) { quoteGeneration.current += 1; setQuote(null); }
    setForm((f) => ({ ...f, [key]: value }));
  };
  const lines = useCallback(() => items.map((i) => ({ productId: i.product_id || i.product?.id, quantity: i.quantity })), [items]);
  useEffect(() => {
    Promise.all([api.get('/mobile/cart'), api.get('/users/me')]).then(([c, u]) => {
      setItems(c.items || []);
      setForm((f) => ({ ...f, customerName: u.full_name || '', customerPhone: u.phone || '', customerWhatsapp: u.whatsapp || '', province: route?.params?.province || u.province || '', deliverySpeed: route?.params?.speed || 'normal', area: u.area || '', address: u.address || '', universityClinic: u.university_clinic || '' }));
    }).catch((e) => setQuoteError(errorText(e))).finally(() => setLoading(false));
  }, [route?.params?.province, route?.params?.speed]);
  useEffect(() => {
    const generation = ++quoteGeneration.current;
    setQuote(null); setQuoteError('');
    if (!items.length || !form.province) return;
    const timer = setTimeout(async () => {
      try {
        const r = await api.post('/mobile/orders/quote', { items: lines(), province: form.province, deliverySpeed: form.deliverySpeed, discountCode: form.discountCode.trim() || undefined });
        if (generation === quoteGeneration.current) setQuote(r);
      } catch (e) { if (generation === quoteGeneration.current) setQuoteError(errorText(e)); }
    }, 350);
    return () => { clearTimeout(timer); quoteGeneration.current += 1; };
  }, [items, lines, form.province, form.deliverySpeed, form.discountCode, retry]);
  const submit = async () => {
    if (sending.current) return;
    if (form.customerName.trim().length < 6 || !/^\+?\d{7,25}$/.test(form.customerPhone)) return Alert.alert('راجع البيانات', 'أدخل الاسم الكامل ورقم هاتف صالحاً.');
    if (!form.province || form.area.trim().length < 2 || form.address.trim().length < 5) return Alert.alert('راجع البيانات', 'اختر المحافظة وأدخل المنطقة والعنوان بالتفصيل.');
    if (form.deliverySpeed === 'very_urgent' && !form.deliveryTimeSlot.trim()) return Alert.alert('وقت التسليم مطلوب', 'حدد الوقت المناسب للتوصيل الفوري.');
    if (form.paymentMethod === 'external_transfer' && (!form.paymentProvider.trim() || !form.paymentReference.trim())) return Alert.alert('راجع بيانات التحويل', 'أدخل مزود التحويل ورقم العملية.');
    if (!form.acceptsReturnPolicy || !quote || !items.length) return Alert.alert('راجع الطلب', 'انتظر حساب الإجمالي ووافق على سياسة الشراء والتوصيل.');
    sending.current = true; setBusy(true);
    try {
      const result = await api.post('/mobile/orders', { ...form, items: lines(), discountCode: form.discountCode.trim() || undefined });
      setItems([]); setQuote(null);
      Alert.alert('تم إنشاء الطلب', `رقم الطلب: ${result.orderNumber}`, [{ text: 'طلباتي', onPress: () => navigation.replace('Dashboard') }]);
    } catch (e) { Alert.alert('تعذر إنشاء الطلب', errorText(e)); } finally { sending.current = false; setBusy(false); }
  };
  return <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <Text style={s.title}>إتمام الشراء</Text><Text style={s.body}>تتولى TopDent إدارة التوصيل لكل الطلبات. تظهر الأجور ضمن الفاتورة أدناه.</Text>
    {loading && <Text style={s.muted}>جارٍ تحميل السلة وبياناتك…</Text>}
    {[['customerName', 'الاسم الكامل'], ['customerPhone', 'رقم الموبايل', 'phone-pad'], ['customerWhatsapp', 'رقم الواتساب (اختياري)', 'phone-pad']].map(([key, label, type]) => <Field key={key} label={label} value={form[key]} onChangeText={(v) => set(key, v)} keyboardType={type} />)}
    <ProvinceSelect value={form.province} onChange={(v) => set('province', v)} />
    {[['area', 'المنطقة'], ['address', 'العنوان التفصيلي'], ['universityClinic', 'الجامعة أو العيادة (اختياري)']].map(([key, label]) => <Field key={key} label={label} value={form[key]} onChangeText={(v) => set(key, v)} />)}
    <Text style={s.section}>وقت التسليم</Text>
    <View style={s.row}>{[['normal', 'عادي'], ['urgent', 'سريع'], ['very_urgent', 'فوري']].map(([v, label]) => <Chip key={v} title={label} active={form.deliverySpeed === v} onPress={() => set('deliverySpeed', v)} />)}</View>
    {form.deliverySpeed === 'very_urgent' && <Field label="موعد التسليم المطلوب" value={form.deliveryTimeSlot} onChangeText={(v) => set('deliveryTimeSlot', v)} />}
    <Text style={s.section}>طريقة الدفع</Text>
    <View style={s.row}>{[['cash_on_delivery', 'عند التسليم'], ['external_transfer', 'تحويل خارجي']].map(([v, label]) => <Chip key={v} title={label} active={form.paymentMethod === v} onPress={() => set('paymentMethod', v)} />)}</View>
    {form.paymentMethod === 'external_transfer' && <><Field label="مزود التحويل" value={form.paymentProvider} onChangeText={(v) => set('paymentProvider', v)} /><Field label="رقم العملية" value={form.paymentReference} onChangeText={(v) => set('paymentReference', v)} /></>}
    <Field label="رمز الخصم (اختياري)" value={form.discountCode} onChangeText={(v) => set('discountCode', v)} />
    <Field label="ملاحظات (اختياري)" value={form.notes} onChangeText={(v) => set('notes', v)} multiline />
    <Chip title={`${form.acceptsReturnPolicy ? '✓' : '—'} أوافق على سياسة الضمان والإرجاع والتوصيل الإلزامي`} active={form.acceptsReturnPolicy} onPress={() => set('acceptsReturnPolicy', !form.acceptsReturnPolicy)} />
    <Text style={s.section}>مجموعات الشحن</Text>
    {(quote?.deliveryGroups || []).map((group, index) => <View key={group.id} style={s.card}>
      <Text style={s.label}>شحنة {index + 1} · {group.speedLabel}</Text>
      {group.items.map((item) => <Text key={item.productId} style={s.detail}>{item.name} × {item.quantity}</Text>)}
      <Text style={s.price}>أجور مشتركة: {money(group.deliveryCost)}</Text>
    </View>)}
    {quote ? <View style={s.card}><Text style={s.detail}>المنتجات: {money(quote.subtotal)}</Text><Text style={s.detail}>الخصم: {money(quote.discountAmount)}</Text><Text style={s.detail}>التوصيل: {money(quote.deliveryCost)}</Text><Text style={s.bigPrice}>الإجمالي: {money(quote.total)}</Text></View> : <Text style={quoteError ? s.error : s.muted}>{quoteError || (form.province ? 'جارٍ حساب التوصيل والإجمالي…' : 'اختر المحافظة لعرض الأجور والإجمالي.')}</Text>}
    {quoteError && <Btn title="إعادة حساب الفاتورة" secondary onPress={() => setRetry((r) => r + 1)} />}
    <Btn title={busy ? 'جارٍ تأكيد الطلب…' : 'تأكيد الطلب'} onPress={submit} disabled={busy || loading || !quote || !items.length} />
  </ScrollView>;
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg }, content: { padding: 18, paddingBottom: 40 }, title: { color: C.ink, fontSize: 25, fontWeight: '900', textAlign: 'right', marginBottom: 12 },
  text: { color: C.ink, textAlign: 'right' }, section: { color: C.ink, fontSize: 20, fontWeight: '800', textAlign: 'right', marginVertical: 16 },
  label: { color: C.ink, fontWeight: '700', textAlign: 'right', marginBottom: 6 }, field: { marginBottom: 12 }, input: { backgroundColor: C.card, color: C.ink, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 13, fontSize: 15, textAlign: 'right' },
  multiline: { minHeight: 100, textAlignVertical: 'top' }, flex: { flex: 1 }, searchRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  horizontal: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingVertical: 10 }, row: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 9, alignItems: 'center', marginVertical: 8 },
  company: { width: 92, minHeight: 95, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 8 },
  companyLogo: { width: 44, height: 44, resizeMode: 'contain' }, companyName: { color: C.ink, textAlign: 'center', fontSize: 12, marginTop: 6 },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 12, padding: 12 }, active: { borderColor: C.primary, backgroundColor: C.border },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12, marginVertical: 14 }, productCard: { width: '48%', flexGrow: 1, maxWidth: '49%', backgroundColor: C.card, borderRadius: 16, padding: 10, borderWidth: 1, borderColor: C.border, marginBottom: 2 },
  makerRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4, marginBottom: 7 }, maker: { color: C.muted, fontSize: 11, flex: 1, textAlign: 'right' }, makerLogo: { width: 20, height: 20, resizeMode: 'contain' },
  square: { width: '100%', aspectRatio: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: C.bg, borderRadius: 10, overflow: 'hidden' }, productImage: { width: '100%', height: '100%', resizeMode: 'contain' },
  productName: { color: C.ink, fontSize: 15, lineHeight: 22, fontWeight: '800', textAlign: 'right', marginTop: 8, minHeight: 44 },
  price: { color: C.primaryDark, fontSize: 16, fontWeight: '800', textAlign: 'right', marginVertical: 8 }, muted: { color: C.muted, textAlign: 'right', fontSize: 12, lineHeight: 20 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 16, marginVertical: 8 }, btn: { backgroundColor: C.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginVertical: 7 },
  btnText: { color: C.card, fontWeight: '800' }, secondary: { backgroundColor: C.card, borderWidth: 1, borderColor: C.primary }, secondaryText: { color: C.primary }, disabled: { opacity: 0.5 },
  error: { color: C.danger, textAlign: 'right', lineHeight: 23, marginVertical: 10 }, empty: { color: C.muted, textAlign: 'center', paddingVertical: 35 },
  gallery: { height: 270, backgroundColor: C.card, borderRadius: 18, overflow: 'hidden' }, heroImage: { height: 270, resizeMode: 'contain' }, placeholder: { height: 270, justifyContent: 'center', alignItems: 'center' },
  imageCounter: { color: C.muted, textAlign: 'center', marginVertical: 12 }, nameEn: { color: C.muted, fontSize: 16, textAlign: 'right', writingDirection: 'ltr' },
  bigPrice: { color: C.primaryDark, fontSize: 23, fontWeight: '900', textAlign: 'right', marginVertical: 14 }, detail: { color: C.ink, lineHeight: 25, textAlign: 'right', marginVertical: 4 }, body: { color: C.muted, lineHeight: 25, textAlign: 'right', marginVertical: 10 },
  icon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }, quantity: { fontSize: 18, fontWeight: '700', color: C.ink },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 }, sheet: { backgroundColor: C.card, borderRadius: 20, padding: 20 }
});
