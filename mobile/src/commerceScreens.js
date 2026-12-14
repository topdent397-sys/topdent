import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors as C, shadow } from './theme';
import { imageUrls, totalsByCurrency } from './domain.cjs';
import { TopBar } from './ui';
import { BrandMark } from './brand';
import { LocationPickerCard, MapboxRouteMap } from './MapboxView';

const money = (value, currency = 'SYP') => `${Number(value ?? 0).toLocaleString('ar-SY')} ${currency === 'USD' ? '$' : 'ل.س'}`;
function Btn({ title, onPress, disabled, secondary = false }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.btn, secondary && s.secondary, disabled && s.disabled]}><Text style={[s.btnText, secondary && s.secondaryText]}>{title}</Text></Pressable>;
}
function Field({ label, value, onChangeText, multiline = false, keyboardType = 'default', onSubmitEditing }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} multiline={multiline} keyboardType={keyboardType} onSubmitEditing={onSubmitEditing} returnKeyType={onSubmitEditing ? 'search' : 'default'} style={[s.input, multiline && s.multiline]} /></View>;
}
function LocationValue({ label, value, placeholder }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text><View style={s.locationValue}><Ionicons name="checkmark-circle" size={17} color="#059669" /><Text style={s.locationValueText}>{value || placeholder}</Text></View></View>;
}
function Chip({ title, active, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[s.chip, active && s.active]}><Text style={s.text}>{title}</Text></Pressable>;
}
function FilterButton({ label, value, icon, active, expanded, onPress, buttonRef }) {
  return <Pressable ref={buttonRef} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityHint="اضغط لفتح خيارات الفلتر" accessibilityState={{ expanded, selected: active }} onPress={onPress} android_ripple={{ color: 'rgba(37,99,235,0.10)' }} style={({ pressed }) => [s.filterButton, (active || expanded) && s.filterButtonActive, pressed && s.pressed]}>
    <View style={s.filterButtonTop}><Ionicons name={icon} size={13} color={active ? C.primary : C.muted} /><Text numberOfLines={1} style={[s.filterButtonLabel, active && s.filterButtonLabelActive]}>{label}</Text><Ionicons name="chevron-down" size={12} color={active ? C.primary : C.muted} /></View>
    <Text numberOfLines={1} style={[s.filterButtonValue, active && s.filterButtonValueActive]}>{value}</Text>
  </Pressable>;
}
function FilterOption({ option, active, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} android_ripple={{ color: 'rgba(37,99,235,0.10)' }} style={({ pressed }) => [s.filterOption, active && s.filterOptionActive, pressed && s.optionPressed]}>
    {option.logo ? <Image source={{ uri: option.logo }} style={s.optionLogo} /> : <Ionicons name={option.icon || 'ellipse-outline'} size={17} color={active ? C.primary : C.muted} />}
    <Text numberOfLines={2} style={[s.filterOptionText, active && s.filterOptionTextActive]}>{option.label}</Text>
    {active && <Ionicons name="checkmark-circle" size={18} color={C.primary} />}
  </Pressable>;
}
export function ProductCard({ product, onPress, catalog = false }) {
  const image = imageUrls(product)[0];
  return <Pressable testID={`product-${product.id}`} accessibilityRole="button" accessibilityLabel={product.name} onPress={onPress} android_ripple={{ color: 'rgba(37,99,235,0.08)' }} style={({ pressed }) => [s.productCard, catalog && s.catalogProductCard, pressed && s.productCardPressed]}>
    <View style={s.makerRow}>
      {product.manufacturer_logo_url ? <Image source={{ uri: product.manufacturer_logo_url }} style={s.makerLogo} /> : <Ionicons name="ribbon-outline" size={16} color={C.primary} />}
      <Text numberOfLines={1} style={s.maker}>{product.manufacturer || 'TopDent'}</Text>
    </View>
    <View style={[s.square, catalog && s.catalogSquare]}>{image ? <Image source={{ uri: image }} style={s.productImage} /> : <BrandMark size={52} light />}</View>
    <Text numberOfLines={2} style={[s.productName, catalog && s.catalogProductName]}>{product.name}</Text>
    <Text style={[s.price, catalog && s.catalogProductPrice]}>{money(product.price, product.currency)}</Text>
    <Text style={[s.muted, catalog && s.catalogProductStock]}>{product.stock_quantity > 0 ? `${product.stock_quantity} قطعة متوفرة` : 'نفد المخزون'}</Text>
  </Pressable>;
}
export function CompanyStrip({ companies = [], selectedCompanyId = '', includeAll = false, title = 'الشركات', onSelect }) {
  const companyName = (company) => company?.company_name || company?.name || 'شركة';
  if (!companies.length) return null;
  const renderCompany = (company, key, selected, onPress, label) => <Pressable key={key} testID={`company-${key}`} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="عرض منتجات هذه الشركة" accessibilityState={{ selected }} onPress={onPress} android_ripple={{ color: 'rgba(37,99,235,0.10)' }} style={({ pressed }) => [s.companyCard, selected && s.companyCardSelected, pressed && s.companyCardPressed]}>
    <View style={[s.companyLogoWrap, selected && s.companyLogoWrapSelected]}>
      {company?.logo_url ? <Image source={{ uri: company.logo_url }} style={s.companyLogo} /> : <Ionicons name="business-outline" size={23} color={selected ? C.primary : C.muted} />}
    </View>
    <Text numberOfLines={1} style={[s.companyName, selected && s.companyNameSelected]}>{label}</Text>
  </Pressable>;
  return <View style={s.companySection}>
    <View style={s.companyHeader}><Text style={s.companyHeading}>{title}</Text><Text style={s.companyCount}>{companies.length} شركة</Text></View>
    <ScrollView style={s.companyScroller} horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled directionalLockEnabled contentContainerStyle={s.companyStrip}>
      {includeAll && renderCompany(null, 'all', !selectedCompanyId, () => onSelect?.(null), 'كل الشركات')}
      {companies.map((company) => {
        const selected = String(company.id) === String(selectedCompanyId);
        const label = companyName(company);
        return renderCompany(company, company.id, selected, () => onSelect?.(company), label);
      })}
    </ScrollView>
  </View>;
}
export function CommerceProducts({ navigation, route }) {
  const window = useWindowDimensions();
  const [products, setProducts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ search: '', merchantId: '', category: '', condition: '', sortBy: 'newest', page: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [openFilter, setOpenFilter] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const generation = useRef(0);
  const filterButtons = useRef({});
  const set = (key, value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  useEffect(() => {
    const companyId = route?.params?.merchantId;
    if (companyId == null || route?.params?.companyFilterKey == null) return;
    setSearch('');
    setFilters({ search: '', merchantId: companyId, category: '', condition: '', sortBy: 'newest', page: 1 });
  }, [route?.params?.companyFilterKey, route?.params?.merchantId]);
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
  const hasActiveFilters = Boolean(filters.search || filters.merchantId || filters.category || filters.condition || filters.sortBy !== 'newest');
  const resetFilters = () => {
    setSearch('');
    setFilters({ search: '', merchantId: '', category: '', condition: '', sortBy: 'newest', page: 1 });
    setOpenFilter(null);
  };
  const openMenu = (key) => {
    if (openFilter === key) { setOpenFilter(null); return; }
    const button = filterButtons.current[key];
    if (button?.measureInWindow) {
      button.measureInWindow((x, y, width, height) => { setMenuAnchor({ x, y, width, height }); setOpenFilter(key); });
    } else {
      setMenuAnchor({ x: window.width / 2 - 44, y: 180, width: 88, height: 54 }); setOpenFilter(key);
    }
  };
  const selectedCompany = companies.find((company) => String(company.id) === String(filters.merchantId));
  const buttonData = [
    { key: 'company', label: 'الشركة', value: selectedCompany?.company_name || 'كل الشركات', icon: 'business-outline', active: Boolean(filters.merchantId) },
    { key: 'category', label: 'التصنيف', value: filters.category || 'كل التصنيفات', icon: 'grid-outline', active: Boolean(filters.category) },
    { key: 'condition', label: 'الحالة', value: filters.condition === 'new' ? 'جديد' : filters.condition === 'used' ? 'مستعمل' : 'الكل', icon: 'pricetag-outline', active: Boolean(filters.condition) },
    { key: 'sortBy', label: 'الترتيب', value: filters.sortBy === 'price_asc' ? 'الأرخص' : filters.sortBy === 'price_desc' ? 'الأغلى' : 'الأحدث', icon: 'swap-vertical-outline', active: filters.sortBy !== 'newest' }
  ];
  const filterOptions = openFilter === 'company'
    ? [{ label: 'كل الشركات', value: '', icon: 'business-outline' }, ...companies.map((company) => ({ label: company.company_name, value: company.id, logo: company.logo_url }))]
    : openFilter === 'category'
      ? [{ label: 'كل التصنيفات', value: '' }, ...categories.map((category) => ({ label: category.name, value: category.name }))]
      : openFilter === 'condition'
        ? [{ label: 'الكل', value: '' }, { label: 'جديد', value: 'new' }, { label: 'مستعمل', value: 'used' }]
        : openFilter === 'sortBy'
          ? [{ label: 'الأحدث', value: 'newest', icon: 'time-outline' }, { label: 'الأرخص', value: 'price_asc', icon: 'trending-down-outline' }, { label: 'الأغلى', value: 'price_desc', icon: 'trending-up-outline' }]
          : [];
  const selectedOptionValue = openFilter === 'company' ? filters.merchantId : openFilter === 'category' ? filters.category : openFilter === 'condition' ? filters.condition : filters.sortBy;
  const selectedOptionLabel = buttonData.find((item) => item.key === openFilter)?.label || '';
  const menuWidth = Math.min(250, Math.max(0, window.width - 24));
  const menuLeft = menuAnchor ? Math.max(12, Math.min(menuAnchor.x + menuAnchor.width / 2 - menuWidth / 2, window.width - menuWidth - 12)) : 12;
  const menuTop = menuAnchor ? Math.max(12, Math.min(menuAnchor.y + menuAnchor.height + 7, window.height - 340)) : 180;
  const applyOption = (option) => {
    const key = openFilter === 'company' ? 'merchantId' : openFilter === 'category' ? 'category' : openFilter === 'condition' ? 'condition' : 'sortBy';
    set(key, option.value);
    setOpenFilter(null);
  };
  const selectCompanyFromStrip = (company) => {
    setOpenFilter(null);
    if (!company) { set('merchantId', ''); return; }
    setSearch('');
    setFilters({ search: '', merchantId: company.id, category: '', condition: '', sortBy: 'newest', page: 1 });
  };
  return <>
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />} onScrollBeginDrag={() => setOpenFilter(null)}>
      <TopBar navigation={navigation} />
      <Text style={[s.title, s.catalogTitle]}>المنتجات</Text>
      <View style={s.searchRow}>
        <View style={s.searchInputWrap}><Ionicons name="search-outline" size={19} color={C.muted} /><TextInput accessibilityLabel="البحث عن منتج" placeholder="ابحث عن منتج أو شركة" placeholderTextColor={C.muted} value={search} onChangeText={setSearch} onSubmitEditing={submitSearch} returnKeyType="search" style={s.searchInput} />
          {search.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="مسح البحث" onPress={() => { setSearch(''); if (filters.search) set('search', ''); }} hitSlop={8}><Ionicons name="close-circle" size={18} color={C.muted} /></Pressable>}
        </View>
        <Pressable accessibilityRole="button" onPress={submitSearch} android_ripple={{ color: 'rgba(255,255,255,0.22)' }} style={({ pressed }) => [s.searchButton, pressed && s.pressed]}><Ionicons name="search" size={16} color={C.card} /><Text style={s.searchButtonText}>بحث</Text></Pressable>
      </View>
      <CompanyStrip companies={companies} selectedCompanyId={filters.merchantId} includeAll onSelect={selectCompanyFromStrip} title="الشركات" />
      <View style={s.filterHeader}>
        <Text style={s.filterHeaderText}>الفلاتر</Text>
        {hasActiveFilters && <Pressable accessibilityRole="button" accessibilityLabel="إعادة ضبط الفلاتر" onPress={resetFilters} style={({ pressed }) => [s.resetButton, pressed && s.pressed]}><Ionicons name="refresh-outline" size={14} color={C.primary} /><Text style={s.resetText}>مسح</Text></Pressable>}
      </View>
      <View style={s.filterButtonsRow}>
        {buttonData.map((item) => <FilterButton key={item.key} label={item.label} value={item.value} icon={item.icon} active={item.active} expanded={openFilter === item.key} buttonRef={(ref) => { filterButtons.current[item.key] = ref; }} onPress={() => openMenu(item.key)} />)}
      </View>
      {error ? <><Text style={s.error}>{error}</Text><Btn title="إعادة المحاولة" secondary onPress={load} /></> : null}
      <View style={s.resultsHeading}><View><Text style={s.resultsTitle}>المنتجات المتاحة</Text><Text style={s.resultsCount}>{products.length} نتيجة ظاهرة</Text></View><View style={s.resultsIcon}><Ionicons name="cube-outline" size={20} color={C.primary} /></View></View>
      <View style={[s.grid, s.catalogGrid]}>{products.map((p) => <ProductCard key={p.id} product={p} catalog onPress={() => navigation.navigate('Product', { id: p.id })} />)}</View>
      {loading && <Text style={s.muted}>جارٍ تحميل المنتجات…</Text>}
      {!loading && !error && !products.length && <Text style={s.empty}>لا توجد منتجات مطابقة. جرّب بحثاً أو شركة أخرى.</Text>}
      {hasMore && <Btn title="عرض المزيد" disabled={loading} secondary onPress={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} />}
    </ScrollView>
    {openFilter && menuAnchor && <Modal transparent animationType="fade" statusBarTranslucent visible onRequestClose={() => setOpenFilter(null)}>
      <View style={s.dropdownOverlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="إغلاق قائمة الفلاتر" onPress={() => setOpenFilter(null)} style={StyleSheet.absoluteFillObject} />
        <View style={[s.dropdownMenu, { top: menuTop, left: menuLeft, width: menuWidth }]}>
          <View style={s.dropdownHeader}><Text style={s.dropdownTitle}>اختر {selectedOptionLabel}</Text><Pressable accessibilityRole="button" accessibilityLabel="إغلاق القائمة" onPress={() => setOpenFilter(null)} hitSlop={8}><Ionicons name="close" size={19} color={C.muted} /></Pressable></View>
          <ScrollView style={s.dropdownOptions} keyboardShouldPersistTaps="handled" nestedScrollEnabled showsVerticalScrollIndicator={filterOptions.length > 5}>
            {filterOptions.map((option) => <FilterOption key={`${openFilter}-${option.value || 'all'}`} option={option} active={selectedOptionValue === option.value} onPress={() => applyOption(option)} />)}
          </ScrollView>
        </View>
      </View>
    </Modal>}
  </>;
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
  const speed = 'normal';
  const [shippingOpen, setShippingOpen] = useState(false);
  const [customerLocation, setCustomerLocation] = useState(null);
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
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
    if (!customerLocation || !cart.items?.length) return;
    setQuoteLoading(true);
    api.post('/mobile/orders/quote', {
      items: cart.items.map((i) => ({ productId: i.product_id, quantity: i.quantity })),
      province: province || 'دمشق',
      deliverySpeed: speed,
      customerLocation
    }).then((q) => { if (active && generation === quoteGeneration.current) setQuote(q); })
      .catch((e) => { if (active && generation === quoteGeneration.current) setQuoteError(errorText(e)); })
      .finally(() => { if (active && generation === quoteGeneration.current) setQuoteLoading(false); });
    return () => { active = false; };
  }, [cart, province, speed, customerLocation]);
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
    {items.map(renderItem)}
    {!loading && !items.length && !error && <Text style={s.empty}>سلتك فارغة. أضف المنتجات لتبدأ طلبك.</Text>}
    {items.length > 0 && <View style={s.card}>
      <Text style={s.label}>ملخص المنتجات (بدون الشحن)</Text>
      {Object.entries(totalsByCurrency(items)).map(([currency, total]) => <Text key={currency} style={s.price}>إجمالي المنتجات: {money(total, currency)}</Text>)}
      <Text style={s.body}>تُحسب تكلفة الشحن على إجمالي مسار السائق لجمع كل منتجات السلة وتوصيلها إليك، وليس لكل منتج بشكل منفصل.</Text>
      {!shippingOpen ? (
        <Btn title="حساب تكلفة الشحن" onPress={() => setShippingOpen(true)} />
      ) : (
        <>
          <LocationPickerCard
            title="حدد موقعك لحساب تكلفة الشحن"
            subtitle="فعّل الموقع، وسيتم فتح الخريطة على موقعك الحالي ثم استخراج المحافظة والمنطقة والعنوان تلقائياً لحساب الشحن بدقة."
            value={customerLocation}
            onChange={(loc) => { quoteGeneration.current += 1; setProvince(loc?.province || ''); setCustomerLocation(loc); }}
          />
          {quoteLoading && <Text style={s.muted}>جارٍ حساب مسار السائق والمسافة الإجمالية وتكلفة الشحن…</Text>}
          {quoteError ? <Text style={s.error}>{quoteError}</Text> : null}
          {quote?.route && (
            <View style={s.routeSummary}>
              <Text style={s.label}>تفاصيل مسار الشحن الإجمالي</Text>
              <Text style={s.detail}>نقاط الاستلام: {quote.route.pickupStops?.length || 1} · المسافة الإجمالية: {quote.route.totalDistanceKm} كم</Text>
              <Text style={s.detail}>الوقت التقديري: {quote.route.estimatedDurationMin} دقيقة · التعرفة: {money(quote.route.pricePerKm)} / كم</Text>
              <Text style={s.price}>تكلفة الشحن الإجمالية: {money(quote.deliveryCost)}</Text>
              <Text style={s.bigPrice}>الإجمالي مع الشحن: {money(quote.total)}</Text>
              <MapboxRouteMap route={quote.route} height={220} />
            </View>
          )}
        </>
      )}
      <Btn
        title={quote ? 'متابعة وتأكيد الطلب' : 'متابعة الشراء'}
        disabled={busy || loading || items.some((i) => i.available === false)}
        onPress={() => navigation.navigate('Checkout', { province: customerLocation?.province || province, speed, customerLocation })}
      />
    </View>}
  </ScrollView>;
}
const initialCheckout = { customerName: '', customerPhone: '', customerWhatsapp: '', province: '', area: '', address: '', universityClinic: '', deliverySpeed: 'normal', deliveryTimeSlot: '', paymentMethod: 'cash_on_delivery', paymentProvider: '', paymentReference: '', discountCode: '', notes: '', acceptsReturnPolicy: false };
export function CommerceCheckout({ navigation, route }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(initialCheckout);
  const [customerLocation, setCustomerLocation] = useState(route?.params?.customerLocation || null);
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
      setForm((f) => ({
        ...f,
        customerName: u.full_name || '',
        customerPhone: u.phone || '',
        customerWhatsapp: u.whatsapp || '',
        province: route?.params?.customerLocation?.province || route?.params?.province || '',
        deliverySpeed: route?.params?.speed || 'normal',
        area: route?.params?.customerLocation?.area || '',
        address: route?.params?.customerLocation?.address || '',
        universityClinic: u.university_clinic || ''
      }));
    }).catch((e) => setQuoteError(errorText(e))).finally(() => setLoading(false));
  }, [route?.params?.province, route?.params?.speed, route?.params?.customerLocation]);
  useEffect(() => {
    const generation = ++quoteGeneration.current;
    setQuote(null); setQuoteError('');
    if (!items.length || !customerLocation) return;
    const timer = setTimeout(async () => {
      try {
        const r = await api.post('/mobile/orders/quote', {
          items: lines(),
          province: form.province || 'دمشق',
          deliverySpeed: form.deliverySpeed,
          customerLocation,
          discountCode: form.discountCode.trim() || undefined
        });
        if (generation === quoteGeneration.current) setQuote(r);
      } catch (e) { if (generation === quoteGeneration.current) setQuoteError(errorText(e)); }
    }, 350);
    return () => { clearTimeout(timer); quoteGeneration.current += 1; };
  }, [items, lines, form.province, form.deliverySpeed, form.discountCode, customerLocation, retry]);
  const submit = async () => {
    if (sending.current) return;
    if (form.customerName.trim().length < 6 || !/^\+?\d{7,25}$/.test(form.customerPhone)) return Alert.alert('راجع البيانات', 'أدخل الاسم الكامل ورقم هاتف صالحاً.');
    if (!form.province || form.area.trim().length < 2 || form.address.trim().length < 5) return Alert.alert('حدد موقع التوصيل', 'يجب اختيار موقعك على الخريطة لاستخراج المحافظة والمنطقة والعنوان تلقائياً.');
    if (!customerLocation) return Alert.alert('موقع التوصيل مطلوب', 'حدد موقعك عبر GPS أو الخريطة لحساب تكلفة الشحن.');
    if (form.deliverySpeed === 'very_urgent' && !form.deliveryTimeSlot.trim()) return Alert.alert('وقت التسليم مطلوب', 'حدد الوقت المناسب للتوصيل الفوري.');
    if (form.paymentMethod === 'external_transfer' && (!form.paymentProvider.trim() || !form.paymentReference.trim())) return Alert.alert('راجع بيانات التحويل', 'أدخل مزود التحويل ورقم العملية.');
    if (!form.acceptsReturnPolicy || !quote || !items.length) return Alert.alert('راجع الطلب', 'انتظر حساب تكلفة الشحن والإجمالي ووافق على سياسة الشراء والتوصيل.');
    sending.current = true; setBusy(true);
    try {
      const result = await api.post('/mobile/orders', {
        ...form,
        customerLocation,
        items: lines(),
        discountCode: form.discountCode.trim() || undefined
      });
      setItems([]); setQuote(null);
      Alert.alert(
        'تم تأكيد الطلب بنجاح',
        `رقم الطلب: ${result.orderNumber}\nتم إرسال الطلب للشركات وإدارة التطبيق مع مسار السائق الكامل.`,
        [{ text: 'طلباتي', onPress: () => navigation.replace('Dashboard') }]
      );
    } catch (e) { Alert.alert('تعذر إنشاء الطلب', errorText(e)); } finally { sending.current = false; setBusy(false); }
  };
  return <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <Text style={s.title}>إتمام الشراء</Text><Text style={s.body}>يجمع سائق TopDent كل منتجات السلة في مسار واحد ويوصلها إلى موقعك المحدد.</Text>
    {loading && <Text style={s.muted}>جارٍ تحميل السلة وبياناتك…</Text>}
    {[['customerName', 'الاسم الكامل'], ['customerPhone', 'رقم الموبايل', 'phone-pad'], ['customerWhatsapp', 'رقم الواتساب (اختياري)', 'phone-pad']].map(([key, label, type]) => <Field key={key} label={label} value={form[key]} onChangeText={(v) => set(key, v)} keyboardType={type} />)}
    <LocationPickerCard
      title="موقع التوصيل (مطلوب لحساب الشحن)"
      subtitle="عند الضغط على تحديد على الخريطة سيطلب التطبيق تفعيل الموقع ويفتح الخريطة على موقعك الحالي، ثم يملأ البيانات تلقائياً."
      value={customerLocation}
      onChange={(loc) => {
        quoteGeneration.current += 1;
        setCustomerLocation(loc);
        setForm((current) => ({ ...current, province: loc?.province || '', area: loc?.area || '', address: loc?.address || '' }));
      }}
    />
    <View style={s.locationSummary}>
      <Text style={s.locationSummaryTitle}>بيانات العنوان المستخرجة من الموقع</Text>
      <LocationValue label="المحافظة" value={form.province} placeholder="ستظهر بعد تحديد الموقع" />
      <LocationValue label="المنطقة" value={form.area} placeholder="ستظهر بعد تحديد الموقع" />
      <LocationValue label="العنوان التفصيلي" value={form.address} placeholder="سيظهر بعد تحديد الموقع" />
    </View>
    <Field label="الجامعة أو العيادة (اختياري)" value={form.universityClinic} onChangeText={(v) => set('universityClinic', v)} />
    <Text style={s.section}>وقت التسليم</Text>
    <View style={s.row}>{[['normal', 'عادي'], ['urgent', 'سريع'], ['very_urgent', 'فوري']].map(([v, label]) => <Chip key={v} title={label} active={form.deliverySpeed === v} onPress={() => set('deliverySpeed', v)} />)}</View>
    {form.deliverySpeed === 'very_urgent' && <Field label="موعد التسليم المطلوب" value={form.deliveryTimeSlot} onChangeText={(v) => set('deliveryTimeSlot', v)} />}
    <Text style={s.section}>طريقة الدفع</Text>
    <View style={s.row}>{[['cash_on_delivery', 'عند التسليم'], ['external_transfer', 'تحويل خارجي']].map(([v, label]) => <Chip key={v} title={label} active={form.paymentMethod === v} onPress={() => set('paymentMethod', v)} />)}</View>
    {form.paymentMethod === 'external_transfer' && <><Field label="مزود التحويل" value={form.paymentProvider} onChangeText={(v) => set('paymentProvider', v)} /><Field label="رقم العملية" value={form.paymentReference} onChangeText={(v) => set('paymentReference', v)} /></>}
    <Field label="رمز الخصم (اختياري)" value={form.discountCode} onChangeText={(v) => set('discountCode', v)} />
    <Field label="ملاحظات (اختياري)" value={form.notes} onChangeText={(v) => set('notes', v)} multiline />
    {quote?.route && (
      <View style={s.card}>
        <Text style={s.label}>مسار التوصيل المحسوب</Text>
        <Text style={s.detail}>المسافة الإجمالية للسائق: {quote.route.totalDistanceKm} كم ({quote.route.estimatedDurationMin} دقيقة)</Text>
        <Text style={s.detail}>نقاط الاستلام: {quote.route.pickupStops?.length || 1} · التعرفة: {money(quote.route.pricePerKm)} / كم</Text>
        <MapboxRouteMap route={quote.route} height={210} />
      </View>
    )}
    {quote ? <View style={s.card}><Text style={s.detail}>قيمة المنتجات: {money(quote.subtotal)}</Text><Text style={s.detail}>الخصم: {money(quote.discountAmount)}</Text><Text style={s.detail}>تكلفة الشحن الإجمالية: {money(quote.deliveryCost)}</Text><Text style={s.bigPrice}>الإجمالي النهائي: {money(quote.total)}</Text></View> : <Text style={quoteError ? s.error : s.muted}>{quoteError || (customerLocation ? 'جارٍ حساب المسار وتكلفة الشحن…' : 'حدد موقعك أعلاه لحساب تكلفة الشحن والإجمالي.')}</Text>}
    {quoteError && <Btn title="إعادة حساب الفاتورة" secondary onPress={() => setRetry((r) => r + 1)} />}
    <View style={s.policyBox}>
      <Chip title={`${form.acceptsReturnPolicy ? '✓' : '—'} أوافق على سياسة الضمان والإرجاع والتوصيل الإلزامي`} active={form.acceptsReturnPolicy} onPress={() => set('acceptsReturnPolicy', !form.acceptsReturnPolicy)} />
    </View>
    <Btn title={busy ? 'جارٍ تأكيد الطلب…' : 'تأكيد الطلب'} onPress={submit} disabled={busy || loading || !quote || !items.length} />
  </ScrollView>;
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg }, content: { padding: 18, paddingBottom: 40 }, title: { color: C.ink, fontSize: 25, fontWeight: '900', textAlign: 'right', marginBottom: 12 },
  catalogTitle: { marginBottom: 6 },
  searchRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginBottom: 8 },
  searchInputWrap: { flex: 1, minHeight: 46, flexDirection: 'row-reverse', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: C.border, borderRadius: 13, backgroundColor: C.card, paddingHorizontal: 11 },
  searchInput: { flex: 1, color: C.ink, minHeight: 44, textAlign: 'right', fontSize: 13 },
  searchButton: { minHeight: 46, minWidth: 70, paddingHorizontal: 12, borderRadius: 13, backgroundColor: C.primary, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 5, overflow: 'hidden' },
  searchButtonText: { color: C.card, fontWeight: '800', fontSize: 13 }, pressed: { opacity: 0.84, transform: [{ scale: 0.97 }] },
  filterHeader: { minHeight: 24, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 },
  filterHeaderText: { color: C.muted, fontSize: 11, fontWeight: '700', textAlign: 'right' },
  resetButton: { flexDirection: 'row-reverse', alignItems: 'center', gap: 3, paddingHorizontal: 5, paddingVertical: 3 }, resetText: { color: C.primary, fontSize: 11, fontWeight: '700' },
  filterButtonsRow: { flexDirection: 'row-reverse', gap: 6, marginBottom: 8 },
  filterButton: { flex: 1, minWidth: 0, minHeight: 51, paddingHorizontal: 4, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, justifyContent: 'center', overflow: 'hidden' },
  filterButtonActive: { borderColor: C.primary, backgroundColor: '#eff6ff' },
  filterButtonTop: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 2 },
  filterButtonLabel: { color: C.ink, fontSize: 10, fontWeight: '800', textAlign: 'center', flexShrink: 1 }, filterButtonLabelActive: { color: C.primaryDark },
  filterButtonValue: { color: C.muted, fontSize: 9, textAlign: 'center', marginTop: 2 }, filterButtonValueActive: { color: C.primary, fontWeight: '800' },
  dropdownOverlay: { flex: 1, backgroundColor: 'transparent' },
  dropdownMenu: { position: 'absolute', maxHeight: 340, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 8, ...shadow, elevation: 14 },
  dropdownHeader: { minHeight: 32, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 5, borderBottomWidth: 1, borderBottomColor: C.border, marginBottom: 3 },
  dropdownTitle: { color: C.ink, fontSize: 12, fontWeight: '800', textAlign: 'right' }, dropdownOptions: { maxHeight: 286 },
  filterOption: { minHeight: 43, flexDirection: 'row-reverse', alignItems: 'center', gap: 9, paddingHorizontal: 8, borderRadius: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  filterOptionActive: { backgroundColor: '#eff6ff' }, optionPressed: { opacity: 0.72 },
  filterOptionText: { flex: 1, color: C.ink, fontSize: 12, lineHeight: 18, textAlign: 'right' }, filterOptionTextActive: { color: C.primaryDark, fontWeight: '800' },
  optionLogo: { width: 24, height: 24, borderRadius: 7, resizeMode: 'contain' },
  resultsHeading: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginTop: 2, marginBottom: 4 },
  resultsTitle: { color: C.ink, textAlign: 'right', fontSize: 18, fontWeight: '900' }, resultsCount: { color: C.muted, textAlign: 'right', fontSize: 11, marginTop: 3 },
  resultsIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' },
  text: { color: C.ink, textAlign: 'right' }, section: { color: C.ink, fontSize: 20, fontWeight: '800', textAlign: 'right', marginVertical: 16 },
  label: { color: C.ink, fontWeight: '700', textAlign: 'right', marginBottom: 6 }, field: { marginBottom: 12 }, input: { backgroundColor: C.card, color: C.ink, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 13, fontSize: 15, textAlign: 'right' },
  locationSummary: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 13, marginBottom: 12 }, locationSummaryTitle: { color: C.primaryDark, fontWeight: '900', textAlign: 'right', marginBottom: 5 },
  locationValue: { minHeight: 46, flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }, locationValueText: { flex: 1, color: C.ink, textAlign: 'right', lineHeight: 21 },
  policyBox: { marginTop: 12, marginBottom: 2, padding: 2, borderRadius: 14, borderWidth: 1, borderColor: '#bfdbfe', backgroundColor: '#eff6ff' },
  multiline: { minHeight: 100, textAlignVertical: 'top' }, flex: { flex: 1 },
  horizontal: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingVertical: 10 }, row: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 9, alignItems: 'center', marginVertical: 8 },
  companySection: { marginTop: 11, marginBottom: 2 },
  companyHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 },
  companyHeading: { color: C.ink, fontSize: 13, fontWeight: '800', textAlign: 'right' }, companyCount: { color: C.muted, fontSize: 10, textAlign: 'left' },
  companyScroller: { direction: 'rtl' }, companyStrip: { direction: 'rtl', flexDirection: 'row', alignItems: 'stretch', gap: 7, paddingHorizontal: 1, paddingBottom: 3 },
  companyCard: { width: 76, minHeight: 86, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: '#e8edf5', borderRadius: 14, paddingHorizontal: 5, paddingVertical: 7 },
  companyCardSelected: { backgroundColor: '#eff6ff', borderColor: C.primary }, companyCardPressed: { opacity: 0.82, transform: [{ scale: 0.97 }] },
  companyLogoWrap: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f3f6fb', borderRadius: 12, overflow: 'hidden' },
  companyLogoWrapSelected: { backgroundColor: '#dbeafe' }, companyLogo: { width: 35, height: 35, resizeMode: 'contain' },
  companyName: { width: '100%', color: C.ink, textAlign: 'center', fontSize: 10, lineHeight: 13, fontWeight: '700', marginTop: 5 }, companyNameSelected: { color: C.primaryDark, fontWeight: '900' },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 12, padding: 12 }, active: { borderColor: C.primary, backgroundColor: C.border },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12, marginVertical: 14 }, productCard: { width: '48%', flexGrow: 1, maxWidth: '49%', backgroundColor: C.card, borderRadius: 16, padding: 10, borderWidth: 1, borderColor: C.border, marginBottom: 2 },
  catalogGrid: { marginTop: 10 }, catalogProductCard: { borderRadius: 19, padding: 11, borderColor: '#e8edf5', ...shadow }, productCardPressed: { opacity: 0.91, transform: [{ scale: 0.985 }] },
  makerRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4, marginBottom: 7 }, maker: { color: C.muted, fontSize: 11, flex: 1, textAlign: 'right' }, makerLogo: { width: 20, height: 20, resizeMode: 'contain' },
  square: { width: '100%', aspectRatio: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: C.bg, borderRadius: 10, overflow: 'hidden' }, catalogSquare: { borderRadius: 13, backgroundColor: '#f4f7fb' }, productImage: { width: '100%', height: '100%', resizeMode: 'contain' },
  productName: { color: C.ink, fontSize: 15, lineHeight: 22, fontWeight: '800', textAlign: 'right', marginTop: 8, minHeight: 44 }, catalogProductName: { fontSize: 14, lineHeight: 21, marginTop: 10 },
  price: { color: C.primaryDark, fontSize: 16, fontWeight: '800', textAlign: 'right', marginVertical: 8 }, catalogProductPrice: { fontSize: 15, marginBottom: 5 }, muted: { color: C.muted, textAlign: 'right', fontSize: 12, lineHeight: 20 }, catalogProductStock: { fontSize: 11 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 16, marginVertical: 8 }, btn: { backgroundColor: C.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginVertical: 7 },
  btnText: { color: C.card, fontWeight: '800' }, secondary: { backgroundColor: C.card, borderWidth: 1, borderColor: C.primary }, secondaryText: { color: C.primary }, disabled: { opacity: 0.5 },
  error: { color: C.danger, textAlign: 'right', lineHeight: 23, marginVertical: 10 }, empty: { color: C.muted, textAlign: 'center', paddingVertical: 35 },
  gallery: { height: 270, backgroundColor: C.card, borderRadius: 18, overflow: 'hidden' }, heroImage: { height: 270, resizeMode: 'contain' }, placeholder: { height: 270, justifyContent: 'center', alignItems: 'center' },
  imageCounter: { color: C.muted, textAlign: 'center', marginVertical: 12 }, nameEn: { color: C.muted, fontSize: 16, textAlign: 'right', writingDirection: 'ltr' },
  bigPrice: { color: C.primaryDark, fontSize: 23, fontWeight: '900', textAlign: 'right', marginVertical: 14 }, detail: { color: C.ink, lineHeight: 25, textAlign: 'right', marginVertical: 4 }, body: { color: C.muted, lineHeight: 25, textAlign: 'right', marginVertical: 10 },
  icon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }, quantity: { fontSize: 18, fontWeight: '700', color: C.ink },
  routeSummary: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.border },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 }, sheet: { backgroundColor: C.card, borderRadius: 20, padding: 20 }
});
