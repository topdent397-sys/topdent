import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors as C, shadow, softShadow } from './theme';
import { FadeInView, ScalePressable, SkeletonBox } from './motion';
import { imageUrls, totalsByCurrency } from './domain.cjs';
import { TopBar } from './ui';
import { BrandMark } from './brand';
import { LocationPickerCard, MapboxRouteMap } from './MapboxView';

const money = (value, currency = 'SYP') => `${Number(value ?? 0).toLocaleString('ar-SY')} ${currency === 'USD' ? '$' : 'ل.س'}`;

function Btn({ title, icon, onPress, disabled, secondary = false, loading = false, style }) {
  return (
    <ScalePressable
      disabled={disabled}
      onPress={onPress}
      style={[s.btn, secondary && s.secondary, disabled && s.disabled, style]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={secondary ? C.primaryDark : '#fff'} />
      ) : icon ? (
        <Ionicons name={icon} size={17} color={secondary ? C.primaryDark : '#fff'} />
      ) : null}
      <Text style={[s.btnText, secondary && s.secondaryText]}>{title}</Text>
    </ScalePressable>
  );
}

function Field({ label, value, onChangeText, multiline = false, keyboardType = 'default', onSubmitEditing, placeholder }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor="#94a3b8"
        multiline={multiline}
        keyboardType={keyboardType}
        onSubmitEditing={onSubmitEditing}
        returnKeyType={onSubmitEditing ? 'search' : 'default'}
        style={[s.input, multiline && s.multiline, focused && s.inputFocused]}
      />
    </View>
  );
}

function LocationValue({ label, value, placeholder }) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.locationValue, !value && s.locationValueEmpty]}>
        <Ionicons name={value ? 'checkmark-circle' : 'location-outline'} size={17} color={value ? '#059669' : C.muted} />
        <Text style={[s.locationValueText, !value && { color: C.muted }]}>{value || placeholder}</Text>
      </View>
    </View>
  );
}

function Chip({ title, icon, active, onPress }) {
  return (
    <ScalePressable
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[s.chip, active && s.active]}
    >
      {icon ? <Ionicons name={icon} size={16} color={active ? C.primaryDark : C.muted} /> : null}
      <Text style={[s.chipText, active && s.chipTextActive]}>{title}</Text>
    </ScalePressable>
  );
}

function FilterButton({ label, value, icon, active, expanded, onPress, buttonRef }) {
  return (
    <Pressable
      ref={buttonRef}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint="اضغط لفتح خيارات الفلتر"
      accessibilityState={{ expanded, selected: active }}
      onPress={onPress}
      android_ripple={{ color: 'rgba(37,99,235,0.10)' }}
      style={({ pressed }) => [s.filterButton, (active || expanded) && s.filterButtonActive, pressed && s.pressed]}
    >
      <View style={s.filterButtonTop}>
        <Ionicons name={icon} size={13} color={active ? C.primary : C.muted} />
        <Text numberOfLines={1} style={[s.filterButtonLabel, active && s.filterButtonLabelActive]}>{label}</Text>
        <Ionicons name="chevron-down" size={12} color={active ? C.primary : C.muted} />
      </View>
      <Text numberOfLines={1} style={[s.filterButtonValue, active && s.filterButtonValueActive]}>{value}</Text>
    </Pressable>
  );
}

function FilterOption({ option, active, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      android_ripple={{ color: 'rgba(37,99,235,0.10)' }}
      style={({ pressed }) => [s.filterOption, active && s.filterOptionActive, pressed && s.optionPressed]}
    >
      {option.logo ? <Image source={{ uri: option.logo }} style={s.optionLogo} /> : <Ionicons name={option.icon || 'ellipse-outline'} size={17} color={active ? C.primary : C.muted} />}
      <Text numberOfLines={2} style={[s.filterOptionText, active && s.filterOptionTextActive]}>{option.label}</Text>
      {active && <Ionicons name="checkmark-circle" size={18} color={C.primary} />}
    </Pressable>
  );
}

export function ProductCard({ product, onPress, catalog = false }) {
  const image = imageUrls(product)[0];
  const inStock = Number(product.stock_quantity || 0) > 0;
  const isUsed = product.condition === 'used';

  return (
    <ScalePressable
      testID={`product-${product.id}`}
      accessibilityLabel={product.name}
      onPress={onPress}
      scaleTo={0.975}
      style={[s.productCard, catalog && s.catalogProductCard]}
    >
      <View style={[s.square, catalog && s.catalogSquare]}>
        {image ? (
          <Image source={{ uri: image }} style={s.productImage} resizeMode="cover" />
        ) : (
          <BrandMark size={48} light />
        )}
        <View style={[s.condBadge, isUsed ? s.condUsed : s.condNew]}>
          <Text style={[s.condText, isUsed ? s.condUsedText : s.condNewText]}>
            {isUsed ? 'مستعمل' : 'جديد'}
          </Text>
        </View>
      </View>

      <View style={s.productBody}>
        {!!product.manufacturer && (
          <View style={s.makerRow}>
            {product.manufacturer_logo_url ? (
              <Image source={{ uri: product.manufacturer_logo_url }} style={s.makerLogo} />
            ) : null}
            <Text numberOfLines={1} style={s.maker}>{product.manufacturer}</Text>
          </View>
        )}
        <Text numberOfLines={2} style={[s.productName, catalog && s.catalogProductName]}>
          {product.name}
        </Text>
        <Text numberOfLines={1} style={[s.price, catalog && s.catalogProductPrice]}>
          {money(product.price, product.currency)}
        </Text>
        <View style={s.stockRow}>
          <View style={[s.stockDot, { backgroundColor: inStock ? '#10b981' : '#ef4444' }]} />
          <Text numberOfLines={1} style={[s.muted, catalog && s.catalogProductStock]}>
            {inStock ? `متوفر (${product.stock_quantity})` : 'نفد المخزون'}
          </Text>
        </View>
      </View>
    </ScalePressable>
  );
}

export function CompanyStrip({ companies = [], selectedCompanyId = '', includeAll = false, title = 'الشركات', onSelect }) {
  const companyName = (company) => company?.company_name || company?.name || 'شركة';
  if (!companies.length) return null;

  const renderCompany = (company, key, selected, onPress, label) => (
    <ScalePressable
      key={key}
      testID={`company-${key}`}
      accessibilityLabel={label}
      accessibilityHint="عرض منتجات هذه الشركة"
      accessibilityState={{ selected }}
      onPress={onPress}
      scaleTo={0.95}
      style={[s.companyCard, selected && s.companyCardSelected]}
    >
      <View style={[s.companyLogoWrap, selected && s.companyLogoWrapSelected]}>
        {company?.logo_url ? <Image source={{ uri: company.logo_url }} style={s.companyLogo} /> : <Ionicons name="business-outline" size={22} color={selected ? C.primary : C.muted} />}
      </View>
      <Text numberOfLines={1} style={[s.companyName, selected && s.companyNameSelected]}>{label}</Text>
    </ScalePressable>
  );

  return (
    <View style={s.companySection}>
      <View style={s.companyHeader}>
        <Text style={s.companyHeading}>{title}</Text>
        <Text style={s.companyCount}>{companies.length} شركة</Text>
      </View>
      <ScrollView style={s.companyScroller} horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled directionalLockEnabled contentContainerStyle={s.companyStrip}>
        {includeAll && renderCompany(null, 'all', !selectedCompanyId, () => onSelect?.(null), 'كل الشركات')}
        {companies.map((company) => {
          const selected = String(company.id) === String(selectedCompanyId);
          const label = companyName(company);
          return renderCompany(company, company.id, selected, () => onSelect?.(company), label);
        })}
      </ScrollView>
    </View>
  );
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
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams(Object.entries({ ...filters, limit: 24 }).filter(([, v]) => v !== ''));
      const result = await api.get(`/mobile/products?${query}`);
      if (request !== generation.current) return;
      setProducts((current) =>
        filters.page === 1
          ? result.products || []
          : [...current, ...(result.products || [])].filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i)
      );
      setHasMore(result.hasMore === true);
    } catch (e) {
      if (request === generation.current) setError(errorText(e));
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
    return () => { generation.current += 1; };
  }, [load]);

  useEffect(() => {
    Promise.all([api.get('/catalog/companies'), api.get('/catalog/categories')])
      .then(([c, cat]) => {
        setCompanies((c.companies || []).filter((company) => !company.is_personal_seller));
        setCategories(cat.categories || []);
      })
      .catch(() => {});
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
      button.measureInWindow((x, y, width, height) => {
        setMenuAnchor({ x, y, width, height });
        setOpenFilter(key);
      });
    } else {
      setMenuAnchor({ x: window.width / 2 - 44, y: 180, width: 88, height: 54 });
      setOpenFilter(key);
    }
  };

  const selectedCompany = companies.find((company) => String(company.id) === String(filters.merchantId));
  const buttonData = [
    { key: 'company', label: 'الشركة', value: selectedCompany?.company_name || 'كل الشركات', icon: 'business-outline', active: Boolean(filters.merchantId) },
    { key: 'category', label: 'التصنيف', value: filters.category || 'كل التصنيفات', icon: 'grid-outline', active: Boolean(filters.category) },
    { key: 'condition', label: 'الحالة', value: filters.condition === 'new' ? 'جديد' : filters.condition === 'used' ? 'مستعمل' : 'الكل', icon: 'pricetag-outline', active: Boolean(filters.condition) },
    { key: 'sortBy', label: 'الترتيب', value: filters.sortBy === 'price_asc' ? 'الأرخص' : filters.sortBy === 'price_desc' ? 'الأغلى' : 'الأحدث', icon: 'swap-vertical-outline', active: filters.sortBy !== 'newest' },
  ];

  const filterOptions =
    openFilter === 'company'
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

  return (
    <>
      <ScrollView
        style={s.screen}
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.primary} />}
        onScrollBeginDrag={() => setOpenFilter(null)}
      >
        <TopBar navigation={navigation} />
        <Text style={[s.title, s.catalogTitle]}>تصفّح المنتجات</Text>
        <View style={s.searchRow}>
          <View style={s.searchInputWrap}>
            <Ionicons name="search-outline" size={19} color={C.muted} />
            <TextInput
              accessibilityLabel="البحث عن منتج"
              placeholder="ابحث عن منتج أو شركة أو تصنيف…"
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
              onSubmitEditing={submitSearch}
              returnKeyType="search"
              style={s.searchInput}
            />
            {search.length > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="مسح البحث" onPress={() => { setSearch(''); if (filters.search) set('search', ''); }} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={C.muted} />
              </Pressable>
            )}
          </View>
          <ScalePressable onPress={submitSearch} style={s.searchButton}>
            <Ionicons name="search" size={16} color={C.card} />
            <Text style={s.searchButtonText}>بحث</Text>
          </ScalePressable>
        </View>

        <CompanyStrip companies={companies} selectedCompanyId={filters.merchantId} includeAll onSelect={selectCompanyFromStrip} title="الشركات" />

        <View style={s.filterHeader}>
          <Text style={s.filterHeaderText}>الفلاتر</Text>
          {hasActiveFilters && (
            <Pressable accessibilityRole="button" accessibilityLabel="إعادة ضبط الفلاتر" onPress={resetFilters} style={({ pressed }) => [s.resetButton, pressed && s.pressed]}>
              <Ionicons name="refresh-outline" size={14} color={C.primary} />
              <Text style={s.resetText}>مسح الكل</Text>
            </Pressable>
          )}
        </View>

        <View style={s.filterButtonsRow}>
          {buttonData.map((item) => (
            <FilterButton
              key={item.key}
              label={item.label}
              value={item.value}
              icon={item.icon}
              active={item.active}
              expanded={openFilter === item.key}
              buttonRef={(ref) => { filterButtons.current[item.key] = ref; }}
              onPress={() => openMenu(item.key)}
            />
          ))}
        </View>

        {error ? (
          <>
            <Text style={s.error}>{error}</Text>
            <Btn title="إعادة المحاولة" secondary onPress={load} />
          </>
        ) : null}

        <View style={s.resultsHeading}>
          <View>
            <Text style={s.resultsTitle}>المنتجات المتاحة</Text>
            <Text style={s.resultsCount}>{products.length} نتيجة ظاهرة</Text>
          </View>
          <View style={s.resultsIcon}>
            <Ionicons name="cube-outline" size={20} color={C.primary} />
          </View>
        </View>

        {loading && !products.length ? (
          <View style={[s.grid, s.catalogGrid]}>
            {[0, 1, 2, 3].map((k) => <SkeletonBox key={k} height={220} radius={16} style={{ width: '48.2%' }} />)}
          </View>
        ) : (
          <View style={[s.grid, s.catalogGrid]}>
            {products.map((p) => (
              <ProductCard key={p.id} product={p} catalog onPress={() => navigation.navigate('Product', { id: p.id })} />
            ))}
          </View>
        )}

        {!loading && !error && !products.length && (
          <View style={s.emptyBox}>
            <Ionicons name="search-outline" size={40} color={C.muted} />
            <Text style={s.empty}>لا توجد منتجات مطابقة. جرّب بحثاً أو شركة أخرى.</Text>
          </View>
        )}

        {hasMore && (
          <Btn title="عرض المزيد" icon="chevron-down" disabled={loading} secondary onPress={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} />
        )}
      </ScrollView>

      {openFilter && menuAnchor && (
        <Modal transparent animationType="fade" statusBarTranslucent visible onRequestClose={() => setOpenFilter(null)}>
          <View style={s.dropdownOverlay}>
            <Pressable accessibilityRole="button" accessibilityLabel="إغلاق قائمة الفلاتر" onPress={() => setOpenFilter(null)} style={StyleSheet.absoluteFillObject} />
            <View style={[s.dropdownMenu, { top: menuTop, left: menuLeft, width: menuWidth }]}>
              <View style={s.dropdownHeader}>
                <Text style={s.dropdownTitle}>اختر {selectedOptionLabel}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="إغلاق القائمة" onPress={() => setOpenFilter(null)} hitSlop={8}>
                  <Ionicons name="close" size={19} color={C.muted} />
                </Pressable>
              </View>
              <ScrollView style={s.dropdownOptions} keyboardShouldPersistTaps="handled" nestedScrollEnabled showsVerticalScrollIndicator={filterOptions.length > 5}>
                {filterOptions.map((option) => (
                  <FilterOption key={`${openFilter}-${option.value || 'all'}`} option={option} active={selectedOptionValue === option.value} onPress={() => applyOption(option)} />
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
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
    setError('');
    setProduct(null);
    setQty(1);
    setImageIndex(0);
    api.get(`/mobile/products/${id}`).then(setProduct).catch((e) => setError(errorText(e)));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const authAction = async (action) => {
    try {
      await action();
    } catch (e) {
      Alert.alert('تعذر تنفيذ الطلب', errorText(e), [
        { text: 'حسناً' },
        ...(e.code === 'AUTH_REQUIRED' || e.code === 'INVALID_TOKEN' ? [{ text: 'تسجيل الدخول', onPress: () => navigation.navigate('Auth') }] : []),
      ]);
    }
  };

  const add = () =>
    authAction(async () => {
      if (busy) return;
      setBusy(true);
      try {
        await api.post('/cart/items', { productId: id, quantity: qty });
        Alert.alert('تمت الإضافة', 'أضيف المنتج إلى السلة بنجاح', [
          { text: 'متابعة التسوق', style: 'cancel' },
          { text: 'عرض السلة', onPress: () => navigation.navigate('Main', { screen: 'Cart' }) },
        ]);
      } finally {
        setBusy(false);
      }
    });

  const sendReport = async () => {
    if (report.trim().length < 2 || reportBusy) return;
    setReportBusy(true);
    try {
      await api.post(`/products/${id}/report`, { reason: report.trim() });
      setReport('');
      setReportOpen(false);
      Alert.alert('تم الإرسال', 'استلم فريق TopDent بلاغك.');
    } catch (e) {
      Alert.alert('تعذر إرسال البلاغ', errorText(e));
    } finally {
      setReportBusy(false);
    }
  };

  if (!product) {
    return (
      <View style={s.content}>
        {error ? (
          <>
            <Text style={s.error}>{error}</Text>
            <Btn title="إعادة المحاولة" onPress={load} />
          </>
        ) : (
          <View style={{ gap: 14 }}>
            <SkeletonBox height={270} radius={22} />
            <SkeletonBox height={28} radius={10} />
            <SkeletonBox height={140} radius={18} />
          </View>
        )}
      </View>
    );
  }

  const images = imageUrls(product);
  const stock = Math.min(999, Number(product.stock_quantity || 0));

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <FadeInView>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={s.gallery}>
          {images.length && width ? (
            <ScrollView
              key={`${id}-${width}`}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => setImageIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
            >
              {images.map((uri) => <Image key={uri} source={{ uri }} style={[s.heroImage, { width }]} />)}
            </ScrollView>
          ) : (
            <View style={s.placeholder}><BrandMark size={80} light /></View>
          )}
          <View style={s.galleryActions}>
            <ScalePressable
              accessibilityLabel="أضف للمفضلة"
              onPress={() => authAction(async () => { await api[favorite ? 'delete' : 'post'](`/favorites/${id}`); setFavorite(!favorite); })}
              style={s.galleryIconBtn}
            >
              <Ionicons name={favorite ? 'heart' : 'heart-outline'} size={22} color={favorite ? '#e11d48' : C.ink} />
            </ScalePressable>
            <ScalePressable
              testID="product-report"
              accessibilityLabel="إبلاغ عن عيب أو مشكلة"
              onPress={() => setReportOpen(true)}
              style={s.galleryIconBtn}
            >
              <Ionicons name="flag-outline" size={20} color={C.muted} />
            </ScalePressable>
          </View>
        </View>
        {images.length > 1 && (
          <View style={s.galleryDots}>
            {images.map((_, i) => <View key={i} style={[s.gDot, i === imageIndex && s.gDotActive]} />)}
          </View>
        )}
      </FadeInView>

      <FadeInView delay={60} style={s.card}>
        <View style={s.productTopBadges}>
          <View style={[s.condBadge, product.condition === 'used' ? s.condUsed : s.condNew]}>
            <Text style={[s.condText, product.condition === 'used' ? s.condUsedText : s.condNewText]}>
              {product.condition === 'used' ? 'مستعمل' : 'جديد'}
            </Text>
          </View>
          <View style={s.stockPill}>
            <View style={[s.stockDot, { backgroundColor: stock > 0 ? '#10b981' : '#ef4444' }]} />
            <Text style={s.stockPillText}>{stock > 0 ? `متوفر (${stock})` : 'نفد المخزون'}</Text>
          </View>
        </View>
        <Text style={s.productDetailTitle}>{product.name}</Text>
        {product.name_en ? <Text style={s.nameEn}>{product.name_en}</Text> : null}
        <Text style={s.bigPrice}>{money(product.price, product.currency)}</Text>
      </FadeInView>

      <FadeInView delay={110} style={s.card}>
        <Text style={s.cardHeading}>المواصفات الأساسية</Text>
        {[
          ['المحافظة', product.seller_province || product.province],
          ['الشركة المصنعة', product.manufacturer],
          ['بلد المنشأ', product.country_of_origin],
          ['الشركة العارضة', product.listing_company],
          ['رمز المنتج', product.code],
          ['مدة الاستخدام بالأشهر', product.usage_duration_months],
          ['الجامعة', product.seller_university],
          ['العيوب', product.defects],
        ]
          .filter(([, value]) => value !== null && value !== undefined && value !== '')
          .map(([label, value]) => (
            <View key={label} style={s.specRow}>
              <Text style={s.specLabel}>{label}</Text>
              <Text style={s.specVal}>{String(value)}</Text>
            </View>
          ))}
      </FadeInView>

      <FadeInView delay={150} style={s.card}>
        <Text style={s.cardHeading}>تفاصيل المنتج</Text>
        <Text style={s.body}>{product.description || 'لا يوجد وصف إضافي.'}</Text>
        {[
          ['المواصفات', product.specifications],
          ['الضمان', product.warranty_details],
          ['الملحقات', product.accessories],
          ['الصيانة', product.maintenance_details],
          ['تاريخ الانتهاء', product.expiration_date],
        ]
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <View key={label} style={{ marginTop: 12 }}>
              <Text style={s.label}>{label}</Text>
              <Text style={s.body}>{String(value)}</Text>
            </View>
          ))}
      </FadeInView>

      {/* Quantity + Add to Cart Bar */}
      <FadeInView delay={190} style={s.buyBar}>
        <View style={s.stepperBox}>
          <ScalePressable disabled={qty <= 1} onPress={() => setQty((q) => q - 1)} style={[s.stepperBtn, qty <= 1 && s.disabled]}>
            <Ionicons name="remove" size={18} color={C.primaryDark} />
          </ScalePressable>
          <Text style={s.quantity}>{qty}</Text>
          <ScalePressable disabled={qty >= stock} onPress={() => setQty((q) => q + 1)} style={[s.stepperBtn, qty >= stock && s.disabled]}>
            <Ionicons name="add" size={18} color={C.primaryDark} />
          </ScalePressable>
        </View>
        <Btn
          title={busy ? 'جارٍ الإضافة…' : stock < 1 ? 'غير متوفر حالياً' : 'أضف إلى السلة'}
          icon="cart-outline"
          loading={busy}
          onPress={add}
          disabled={busy || stock < 1}
          style={{ flex: 1, marginVertical: 0 }}
        />
      </FadeInView>

      <Modal transparent visible={reportOpen} animationType="slide" onRequestClose={() => setReportOpen(false)}>
        <View style={s.overlay}>
          <View style={s.sheet}>
            <Text style={s.cardHeading}>إبلاغ عن مشكلة</Text>
            <Field label="وصف المشكلة" value={report} onChangeText={setReport} multiline placeholder="اكتب تفاصيل العيب أو المشكلة…" />
            <Btn title={reportBusy ? 'جارٍ الإرسال…' : 'إرسال البلاغ'} onPress={sendReport} disabled={reportBusy || report.trim().length < 2} loading={reportBusy} />
            <Btn title="إلغاء" secondary onPress={() => setReportOpen(false)} />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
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
    setLoading(true);
    setError('');
    try {
      setCart(await api.get('/mobile/cart'));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    let active = true;
    const generation = ++quoteGeneration.current;
    setQuote(null);
    setQuoteError('');
    if (!customerLocation || !cart.items?.length) return;
    setQuoteLoading(true);
    api.post('/mobile/orders/quote', {
      items: cart.items.map((i) => ({ productId: i.product_id, quantity: i.quantity })),
      province: province || 'دمشق',
      deliverySpeed: speed,
      customerLocation,
    })
      .then((q) => { if (active && generation === quoteGeneration.current) setQuote(q); })
      .catch((e) => { if (active && generation === quoteGeneration.current) setQuoteError(errorText(e)); })
      .finally(() => { if (active && generation === quoteGeneration.current) setQuoteLoading(false); });
    return () => { active = false; };
  }, [cart, province, speed, customerLocation]);

  const change = async (item, delta) => {
    if (busy) return;
    setBusy(true);
    try {
      const quantity = item.quantity + delta;
      if (quantity < 1) await api.delete(`/cart/${item.id}`);
      else await api.patch(`/cart/${item.id}`, { quantity });
      await load();
    } catch (e) {
      Alert.alert('تعذر تحديث السلة', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const items = cart.items || [];
  const totalCount = items.reduce((sum, i) => sum + Number(i.quantity || 0), 0);

  const renderItem = (item, idx) => {
    const thumb = imageUrls(item.product)[0];
    const maxStock = Math.min(999, Number(item.product?.stock_quantity || 0));
    const lineTotal = Number(item.product?.price || 0) * Number(item.quantity || 1);

    return (
      <FadeInView key={item.id} delay={Math.min(idx * 45, 220)} style={s.cartItemCard}>
        <View style={s.cartItemTop}>
          <View style={s.cartThumbWrap}>
            {thumb ? <Image source={{ uri: thumb }} style={s.cartThumb} /> : <BrandMark size={40} light />}
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={2} style={s.cartItemName}>{item.product?.name || 'منتج غير متاح'}</Text>
            <Text style={s.cartUnitPrice}>سعر القطعة: {money(item.product?.price, item.product?.currency)}</Text>
            <Text style={s.cartLinePrice}>{money(lineTotal, item.product?.currency)}</Text>
          </View>
          <ScalePressable disabled={busy} onPress={() => change(item, -item.quantity)} style={s.trashBtn}>
            <Ionicons name="trash-outline" size={18} color={C.danger} />
          </ScalePressable>
        </View>

        {item.available === false && <Text style={s.error}>الكمية أو المنتج غير متاح. عدّل السلة للمتابعة.</Text>}

        <View style={s.cartStepperRow}>
          <Text style={s.muted}>الكمية المطلوبة</Text>
          <View style={s.stepperBox}>
            <ScalePressable disabled={busy} onPress={() => change(item, -1)} style={s.stepperBtn}>
              <Ionicons name="remove" size={17} color={C.primaryDark} />
            </ScalePressable>
            <Text style={s.quantity}>{item.quantity}</Text>
            <ScalePressable disabled={busy || item.quantity >= maxStock} onPress={() => change(item, 1)} style={[s.stepperBtn, item.quantity >= maxStock && s.disabled]}>
              <Ionicons name="add" size={17} color={C.primaryDark} />
            </ScalePressable>
          </View>
        </View>
      </FadeInView>
    );
  };

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.primary} />}
    >
      <TopBar navigation={navigation} />
      <View style={s.cartHeaderRow}>
        <Text style={s.title}>سلة الشراء</Text>
        {totalCount > 0 && (
          <View style={s.cartCountPill}>
            <Text style={s.cartCountText}>{totalCount} قطعة</Text>
          </View>
        )}
      </View>

      {error && (
        <View style={s.card}>
          <Text style={s.error}>{error}</Text>
          <Btn title="تسجيل الدخول" icon="log-in-outline" onPress={() => navigation.navigate('Auth')} />
        </View>
      )}

      {items.map(renderItem)}

      {!loading && !items.length && !error && (
        <FadeInView style={s.emptyCartCard}>
          <View style={s.emptyCartIcon}>
            <Ionicons name="cart-outline" size={44} color={C.primary} />
          </View>
          <Text style={s.emptyCartTitle}>سلة الشراء فارغة حالياً</Text>
          <Text style={s.emptyCartSub}>تصفّح أدوات ومنتجات طب الأسنان وأضف ما تحتاجه لتبدأ طلبك.</Text>
          <Btn title="تصفح المنتجات الآن" icon="grid-outline" onPress={() => navigation.navigate('Products')} style={{ width: '100%' }} />
        </FadeInView>
      )}

      {items.length > 0 && (
        <FadeInView delay={120} style={s.summaryCard}>
          <Text style={s.cardHeading}>ملخص السلة والشحن</Text>
          {Object.entries(totalsByCurrency(items)).map(([currency, total]) => (
            <View key={currency} style={s.specRow}>
              <Text style={s.specLabel}>إجمالي المنتجات ({currency})</Text>
              <Text style={s.summaryPrice}>{money(total, currency)}</Text>
            </View>
          ))}
          <Text style={s.shippingHint}>
            تُحسب أجرة الشحن على إجمالي مسار السائق لجمع كل منتجات السلة وتوصيلها إليك دفعة واحدة.
          </Text>

          {!shippingOpen ? (
            <Btn title="حساب تكلفة الشحن على الخريطة" icon="map-outline" secondary onPress={() => setShippingOpen(true)} />
          ) : (
            <View style={{ marginTop: 8 }}>
              <LocationPickerCard
                title="حدد موقعك لحساب تكلفة الشحن"
                subtitle="فعّل الموقع، وسيتم فتح الخريطة على موقعك الحالي ثم استخراج المحافظة والمنطقة والعنوان تلقائياً."
                value={customerLocation}
                onChange={(loc) => { quoteGeneration.current += 1; setProvince(loc?.province || ''); setCustomerLocation(loc); }}
              />
              {quoteLoading && <Text style={s.muted}>جارٍ حساب مسار السائق والمسافة الإجمالية وتكلفة الشحن…</Text>}
              {quoteError ? <Text style={s.error}>{quoteError}</Text> : null}
              {quote?.route && (
                <View style={s.routeSummary}>
                  <Text style={s.label}>تفاصيل مسار الشحن الإجمالي</Text>
                  <Text style={s.detail}>نقاط الاستلام: {quote.route.pickupStops?.length || 1} · المسافة: {quote.route.totalDistanceKm} كم</Text>
                  <Text style={s.detail}>الوقت التقديري: {quote.route.estimatedDurationMin} دقيقة · التعرفة: {money(quote.route.pricePerKm)} / كم</Text>
                  <Text style={s.price}>تكلفة الشحن: {money(quote.deliveryCost)}</Text>
                  <Text style={s.bigPrice}>الإجمالي مع الشحن: {money(quote.total)}</Text>
                  <MapboxRouteMap route={quote.route} height={220} />
                </View>
              )}
            </View>
          )}

          <Btn
            title={quote ? 'متابعة وتأكيد الطلب' : 'متابعة الشراء'}
            icon="arrow-back"
            disabled={busy || loading || items.some((i) => i.available === false)}
            onPress={() => navigation.navigate('Checkout', { province: customerLocation?.province || province, speed, customerLocation })}
          />
        </FadeInView>
      )}
    </ScrollView>
  );
}

const initialCheckout = {
  customerName: '',
  customerPhone: '',
  customerWhatsapp: '',
  province: '',
  area: '',
  address: '',
  universityClinic: '',
  deliverySpeed: 'normal',
  deliveryTimeSlot: '',
  paymentMethod: 'cash_on_delivery',
  paymentProvider: '',
  paymentReference: '',
  discountCode: '',
  notes: '',
  acceptsReturnPolicy: false,
};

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
    Promise.all([api.get('/mobile/cart'), api.get('/users/me')])
      .then(([c, u]) => {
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
          universityClinic: u.university_clinic || '',
        }));
      })
      .catch((e) => setQuoteError(errorText(e)))
      .finally(() => setLoading(false));
  }, [route?.params?.province, route?.params?.speed, route?.params?.customerLocation]);

  useEffect(() => {
    const generation = ++quoteGeneration.current;
    setQuote(null);
    setQuoteError('');
    if (!items.length || !customerLocation) return;
    const timer = setTimeout(async () => {
      try {
        const r = await api.post('/mobile/orders/quote', {
          items: lines(),
          province: form.province || 'دمشق',
          deliverySpeed: form.deliverySpeed,
          customerLocation,
          discountCode: form.discountCode.trim() || undefined,
        });
        if (generation === quoteGeneration.current) setQuote(r);
      } catch (e) {
        if (generation === quoteGeneration.current) setQuoteError(errorText(e));
      }
    }, 350);
    return () => { clearTimeout(timer); quoteGeneration.current += 1; };
  }, [items, lines, form.province, form.deliverySpeed, form.discountCode, customerLocation, retry]);

  const submit = async () => {
    if (sending.current) return;
    if (form.customerName.trim().length < 6 || !/^\+?\d{7,25}$/.test(form.customerPhone)) {
      return Alert.alert('راجع البيانات', 'أدخل الاسم الكامل ورقم هاتف صالحاً.');
    }
    if (!form.province || form.area.trim().length < 2 || form.address.trim().length < 5) {
      return Alert.alert('حدد موقع التوصيل', 'يجب اختيار موقعك على الخريطة لاستخراج المحافظة والمنطقة والعنوان تلقائياً.');
    }
    if (!customerLocation) return Alert.alert('موقع التوصيل مطلوب', 'حدد موقعك عبر GPS أو الخريطة لحساب تكلفة الشحن.');
    if (form.deliverySpeed === 'very_urgent' && !form.deliveryTimeSlot.trim()) {
      return Alert.alert('وقت التسليم مطلوب', 'حدد الوقت المناسب للتوصيل الفوري.');
    }
    if (form.paymentMethod === 'external_transfer' && (!form.paymentProvider.trim() || !form.paymentReference.trim())) {
      return Alert.alert('راجع بيانات التحويل', 'أدخل مزود التحويل ورقم العملية.');
    }
    if (!form.acceptsReturnPolicy || !quote || !items.length) {
      return Alert.alert('راجع الطلب', 'انتظر حساب تكلفة الشحن والإجمالي ووافق على سياسة الشراء والتوصيل.');
    }
    sending.current = true;
    setBusy(true);
    try {
      const result = await api.post('/mobile/orders', {
        ...form,
        customerLocation,
        items: lines(),
        discountCode: form.discountCode.trim() || undefined,
      });
      setItems([]);
      setQuote(null);
      Alert.alert(
        'تم تأكيد الطلب بنجاح',
        `رقم الطلب: ${result.orderNumber}\nتم إرسال الطلب للشركات وإدارة التطبيق مع مسار السائق الكامل.`,
        [{ text: 'طلباتي', onPress: () => navigation.replace('Dashboard') }]
      );
    } catch (e) {
      Alert.alert('تعذر إنشاء الطلب', errorText(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Text style={s.title}>إتمام الطلب</Text>
      <Text style={s.body}>يجمع سائق TopDent كل منتجات السلة في مسار واحد ويوصلها مباشرة إلى موقعك.</Text>
      {loading && <SkeletonBox height={120} radius={18} style={{ marginBottom: 12 }} />}

      {/* Step 1: Recipient Info */}
      <FadeInView style={s.card}>
        <View style={s.stepHeader}>
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>1</Text></View>
          <Text style={s.cardHeading}>بيانات المستلم</Text>
        </View>
        {[
          ['customerName', 'الاسم الكامل'],
          ['customerPhone', 'رقم الموبايل', 'phone-pad'],
          ['customerWhatsapp', 'رقم الواتساب (اختياري)', 'phone-pad'],
        ].map(([key, label, type]) => (
          <Field key={key} label={label} value={form[key]} onChangeText={(v) => set(key, v)} keyboardType={type} />
        ))}
        <Field label="الجامعة أو العيادة (اختياري)" value={form.universityClinic} onChangeText={(v) => set('universityClinic', v)} />
      </FadeInView>

      {/* Step 2: Delivery Location */}
      <FadeInView delay={60} style={s.card}>
        <View style={s.stepHeader}>
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>2</Text></View>
          <Text style={s.cardHeading}>موقع التوصيل على الخريطة</Text>
        </View>
        <LocationPickerCard
          title="حدد موقعك لحساب الشحن"
          subtitle="سيتم فتح الخريطة على موقعك الحالي واستخراج المحافظة والمنطقة والعنوان تلقائياً."
          value={customerLocation}
          onChange={(loc) => {
            quoteGeneration.current += 1;
            setCustomerLocation(loc);
            setForm((current) => ({ ...current, province: loc?.province || '', area: loc?.area || '', address: loc?.address || '' }));
          }}
        />
        <View style={s.locationSummary}>
          <LocationValue label="المحافظة" value={form.province} placeholder="ستظهر بعد تحديد الموقع" />
          <LocationValue label="المنطقة" value={form.area} placeholder="ستظهر بعد تحديد الموقع" />
          <LocationValue label="العنوان التفصيلي" value={form.address} placeholder="سيظهر بعد تحديد الموقع" />
        </View>
      </FadeInView>

      {/* Step 3: Delivery Speed & Payment */}
      <FadeInView delay={110} style={s.card}>
        <View style={s.stepHeader}>
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>3</Text></View>
          <Text style={s.cardHeading}>سرعة التوصيل وطريقة الدفع</Text>
        </View>
        <Text style={s.label}>وقت التسليم</Text>
        <View style={s.row}>
          {[
            ['normal', 'عادي', 'time-outline'],
            ['urgent', 'سريع', 'flash-outline'],
            ['very_urgent', 'فوري', 'rocket-outline'],
          ].map(([v, label, icon]) => (
            <Chip key={v} title={label} icon={icon} active={form.deliverySpeed === v} onPress={() => set('deliverySpeed', v)} />
          ))}
        </View>
        {form.deliverySpeed === 'very_urgent' && (
          <Field label="موعد التسليم المطلوب" value={form.deliveryTimeSlot} onChangeText={(v) => set('deliveryTimeSlot', v)} placeholder="مثال: اليوم الساعة 4 عصراً" />
        )}

        <Text style={[s.label, { marginTop: 10 }]}>طريقة الدفع</Text>
        <View style={s.row}>
          {[
            ['cash_on_delivery', 'عند التسليم', 'cash-outline'],
            ['external_transfer', 'تحويل خارجي', 'card-outline'],
          ].map(([v, label, icon]) => (
            <Chip key={v} title={label} icon={icon} active={form.paymentMethod === v} onPress={() => set('paymentMethod', v)} />
          ))}
        </View>
        {form.paymentMethod === 'external_transfer' && (
          <>
            <Field label="مزود التحويل" value={form.paymentProvider} onChangeText={(v) => set('paymentProvider', v)} placeholder="مثال: الهرم / الفؤاد / سيريتل كاش" />
            <Field label="رقم العملية" value={form.paymentReference} onChangeText={(v) => set('paymentReference', v)} />
          </>
        )}
        <Field label="رمز الخصم (اختياري)" value={form.discountCode} onChangeText={(v) => set('discountCode', v)} placeholder="أدخل كود الخصم إن وجد" />
        <Field label="ملاحظات للسائق أو الشركة (اختياري)" value={form.notes} onChangeText={(v) => set('notes', v)} multiline />
      </FadeInView>

      {/* Step 4: Route & Invoice Summary */}
      {quote?.route && (
        <FadeInView delay={150} style={s.card}>
          <Text style={s.cardHeading}>مسار التوصيل المحسوب</Text>
          <Text style={s.detail}>المسافة الإجمالية: {quote.route.totalDistanceKm} كم ({quote.route.estimatedDurationMin} دقيقة)</Text>
          <Text style={s.detail}>نقاط الاستلام: {quote.route.pickupStops?.length || 1} · التعرفة: {money(quote.route.pricePerKm)} / كم</Text>
          <MapboxRouteMap route={quote.route} height={210} />
        </FadeInView>
      )}

      {quote ? (
        <FadeInView delay={180} style={s.summaryCard}>
          <Text style={s.cardHeading}>ملخص الفاتورة النهائية</Text>
          <View style={s.specRow}><Text style={s.specLabel}>قيمة المنتجات</Text><Text style={s.specVal}>{money(quote.subtotal)}</Text></View>
          <View style={s.specRow}><Text style={s.specLabel}>الخصم</Text><Text style={s.specVal}>{money(quote.discountAmount)}</Text></View>
          <View style={s.specRow}><Text style={s.specLabel}>تكلفة الشحن الإجمالية</Text><Text style={s.specVal}>{money(quote.deliveryCost)}</Text></View>
          <View style={[s.specRow, { borderBottomWidth: 0, paddingTop: 12 }]}>
            <Text style={[s.specLabel, { fontSize: 15, color: C.ink }]}>الإجمالي النهائي</Text>
            <Text style={s.bigPrice}>{money(quote.total)}</Text>
          </View>
        </FadeInView>
      ) : (
        <Text style={quoteError ? s.error : s.muted}>
          {quoteError || (customerLocation ? 'جارٍ حساب المسار وتكلفة الشحن…' : 'حدد موقعك أعلاه لحساب تكلفة الشحن والإجمالي.')}
        </Text>
      )}

      {quoteError && <Btn title="إعادة حساب الفاتورة" secondary onPress={() => setRetry((r) => r + 1)} />}

      <Pressable onPress={() => set('acceptsReturnPolicy', !form.acceptsReturnPolicy)} style={s.policyBox}>
        <View style={[s.checkbox, form.acceptsReturnPolicy && s.checkboxActive]}>
          {form.acceptsReturnPolicy && <Ionicons name="checkmark" size={14} color="#fff" />}
        </View>
        <Text style={s.policyText}>أوافق على سياسة الضمان والإرجاع والتوصيل الإلزامي عبر TopDent</Text>
      </Pressable>

      <Btn
        title={busy ? 'جارٍ تأكيد الطلب…' : 'تأكيد الطلب الآن'}
        icon="checkmark-circle-outline"
        loading={busy}
        onPress={submit}
        disabled={busy || loading || !quote || !items.length}
      />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 18, paddingBottom: 46 },
  title: { color: C.ink, fontSize: 24, fontWeight: '900', textAlign: 'right', marginBottom: 10 },
  catalogTitle: { marginBottom: 8 },
  searchRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginBottom: 10 },
  searchInputWrap: { flex: 1, minHeight: 48, flexDirection: 'row-reverse', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: C.border, borderRadius: 15, backgroundColor: C.card, paddingHorizontal: 12, ...shadow },
  searchInput: { flex: 1, color: C.ink, minHeight: 44, textAlign: 'right', fontSize: 13.5 },
  searchButton: { minHeight: 48, minWidth: 74, paddingHorizontal: 14, borderRadius: 15, backgroundColor: C.primary, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 5, ...softShadow },
  searchButtonText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  pressed: { opacity: 0.84, transform: [{ scale: 0.97 }] },
  filterHeader: { minHeight: 24, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  filterHeaderText: { color: C.muted, fontSize: 11.5, fontWeight: '800', textAlign: 'right' },
  resetButton: { flexDirection: 'row-reverse', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 3 },
  resetText: { color: C.primary, fontSize: 11.5, fontWeight: '800' },
  filterButtonsRow: { flexDirection: 'row-reverse', gap: 6, marginBottom: 10 },
  filterButton: { flex: 1, minWidth: 0, minHeight: 52, paddingHorizontal: 5, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, justifyContent: 'center', overflow: 'hidden' },
  filterButtonActive: { borderColor: C.primary, backgroundColor: '#eff6ff' },
  filterButtonTop: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 2 },
  filterButtonLabel: { color: C.ink, fontSize: 10, fontWeight: '800', textAlign: 'center', flexShrink: 1 },
  filterButtonLabelActive: { color: C.primaryDark },
  filterButtonValue: { color: C.muted, fontSize: 9.5, textAlign: 'center', marginTop: 2 },
  filterButtonValueActive: { color: C.primary, fontWeight: '800' },
  dropdownOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.12)' },
  dropdownMenu: { position: 'absolute', maxHeight: 340, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 18, padding: 8, ...shadow, elevation: 14 },
  dropdownHeader: { minHeight: 32, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 5, borderBottomWidth: 1, borderBottomColor: C.border, marginBottom: 3 },
  dropdownTitle: { color: C.ink, fontSize: 12, fontWeight: '800', textAlign: 'right' },
  dropdownOptions: { maxHeight: 286 },
  filterOption: { minHeight: 44, flexDirection: 'row-reverse', alignItems: 'center', gap: 9, paddingHorizontal: 8, borderRadius: 11, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  filterOptionActive: { backgroundColor: '#eff6ff' },
  optionPressed: { opacity: 0.72 },
  filterOptionText: { flex: 1, color: C.ink, fontSize: 12.5, lineHeight: 18, textAlign: 'right' },
  filterOptionTextActive: { color: C.primaryDark, fontWeight: '800' },
  optionLogo: { width: 24, height: 24, borderRadius: 7, resizeMode: 'contain' },
  resultsHeading: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginBottom: 4 },
  resultsTitle: { color: C.ink, textAlign: 'right', fontSize: 18, fontWeight: '900' },
  resultsCount: { color: C.muted, textAlign: 'right', fontSize: 11.5, marginTop: 2 },
  resultsIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' },
  label: { color: C.ink, fontWeight: '800', fontSize: 13, textAlign: 'right', marginBottom: 6 },
  field: { marginBottom: 12 },
  input: { backgroundColor: '#fafcff', color: C.ink, borderWidth: 1.2, borderColor: C.border, borderRadius: 14, padding: 13, fontSize: 14.5, textAlign: 'right' },
  inputFocused: { borderColor: C.primary, backgroundColor: '#fff' },
  locationSummary: { marginTop: 8 },
  locationValue: { minHeight: 46, flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', borderRadius: 13, paddingHorizontal: 12, paddingVertical: 10 },
  locationValueEmpty: { backgroundColor: '#f8fafc', borderColor: C.border },
  locationValueText: { flex: 1, color: C.ink, textAlign: 'right', lineHeight: 20, fontSize: 13.5 },
  policyBox: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, marginTop: 10, marginBottom: 6, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#bfdbfe', backgroundColor: '#eff6ff' },
  checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: '#93c5fd', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  checkboxActive: { backgroundColor: C.primary, borderColor: C.primary },
  policyText: { flex: 1, color: C.ink, fontSize: 13, fontWeight: '700', textAlign: 'right', lineHeight: 20 },
  multiline: { minHeight: 94, textAlignVertical: 'top' },
  row: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginVertical: 6 },
  companySection: { marginTop: 10, marginBottom: 6 },
  companyHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  companyHeading: { color: C.ink, fontSize: 15, fontWeight: '900', textAlign: 'right' },
  companyCount: { color: C.muted, fontSize: 11, fontWeight: '700' },
  companyScroller: { direction: 'rtl' },
  companyStrip: { direction: 'rtl', flexDirection: 'row', alignItems: 'stretch', gap: 8, paddingHorizontal: 1, paddingBottom: 4 },
  companyCard: { width: 80, minHeight: 90, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: '#e8edf5', borderRadius: 16, paddingHorizontal: 6, paddingVertical: 8, ...shadow },
  companyCardSelected: { backgroundColor: '#eff6ff', borderColor: C.primary },
  companyLogoWrap: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f3f6fb', borderRadius: 13, overflow: 'hidden' },
  companyLogoWrapSelected: { backgroundColor: '#dbeafe' },
  companyLogo: { width: 36, height: 36, resizeMode: 'contain' },
  companyName: { width: '100%', color: C.ink, textAlign: 'center', fontSize: 10.5, lineHeight: 14, fontWeight: '700', marginTop: 6 },
  companyNameSelected: { color: C.primaryDark, fontWeight: '900' },
  chip: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, borderWidth: 1.2, borderColor: C.border, backgroundColor: C.card, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 10 },
  active: { borderColor: C.primary, backgroundColor: C.primarySoft },
  chipText: { color: C.inkSoft, fontWeight: '700', fontSize: 13 },
  chipTextActive: { color: C.primaryDark, fontWeight: '900' },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, marginVertical: 10 },
  productCard: {
    width: '48.2%',
    backgroundColor: C.card,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e8edf5',
    ...shadow,
  },
  catalogGrid: { marginTop: 8 },
  catalogProductCard: { borderRadius: 16 },
  square: {
    width: '100%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f3f6fb',
    position: 'relative',
    overflow: 'hidden',
  },
  catalogSquare: {},
  productImage: { width: '100%', height: '100%' },
  condBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  condNew: { backgroundColor: 'rgba(236, 253, 245, 0.94)' },
  condUsed: { backgroundColor: 'rgba(255, 251, 235, 0.94)' },
  condText: { fontSize: 10, fontWeight: '800' },
  condNewText: { color: '#047857' },
  condUsedText: { color: '#b45309' },
  productBody: { padding: 10 },
  makerRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4, marginBottom: 4 },
  maker: { color: C.muted, fontSize: 11, fontWeight: '600', flex: 1, textAlign: 'right' },
  makerLogo: { width: 15, height: 15, resizeMode: 'contain' },
  productName: { color: C.ink, fontSize: 13.5, lineHeight: 19, fontWeight: '700', textAlign: 'right', minHeight: 38 },
  catalogProductName: { fontSize: 13.5, lineHeight: 19 },
  price: { color: C.primaryDark, fontSize: 15, fontWeight: '900', textAlign: 'right', marginTop: 6, marginBottom: 5 },
  catalogProductPrice: { fontSize: 15 },
  stockRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5 },
  stockDot: { width: 6, height: 6, borderRadius: 3 },
  muted: { color: C.muted, textAlign: 'right', fontSize: 11, lineHeight: 16 },
  catalogProductStock: { fontSize: 11 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: '#edf2f7', borderRadius: 20, padding: 16, marginVertical: 7, ...shadow },
  summaryCard: { backgroundColor: C.card, borderWidth: 1.5, borderColor: C.primaryBorder, borderRadius: 22, padding: 18, marginVertical: 10, ...shadow },
  cardHeading: { color: C.ink, fontSize: 17, fontWeight: '900', textAlign: 'right', marginBottom: 10 },
  stepHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9, marginBottom: 12 },
  stepBadge: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' },
  stepBadgeText: { color: C.primaryDark, fontWeight: '900', fontSize: 13 },
  btn: { flexDirection: 'row-reverse', gap: 8, backgroundColor: C.primary, borderRadius: 15, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', marginVertical: 7, ...softShadow },
  btnText: { color: '#fff', fontWeight: '900', fontSize: 14.5 },
  secondary: { backgroundColor: C.primarySoft, borderWidth: 1.2, borderColor: C.primaryBorder, shadowOpacity: 0, elevation: 0 },
  secondaryText: { color: C.primaryDark },
  disabled: { opacity: 0.5 },
  error: { color: C.danger, textAlign: 'right', lineHeight: 22, marginVertical: 8, fontWeight: '700' },
  emptyBox: { alignItems: 'center', paddingVertical: 38, gap: 8 },
  empty: { color: C.muted, textAlign: 'center', fontSize: 14, fontWeight: '700' },
  gallery: { height: 280, backgroundColor: C.card, borderRadius: 22, overflow: 'hidden', position: 'relative', ...shadow },
  galleryActions: { position: 'absolute', top: 12, left: 12, gap: 8 },
  galleryIconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center', ...shadow },
  galleryDots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10, marginBottom: 4 },
  gDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#cbd5e1' },
  gDotActive: { width: 20, backgroundColor: C.primary },
  heroImage: { height: 280, resizeMode: 'contain' },
  placeholder: { height: 280, justifyContent: 'center', alignItems: 'center' },
  productTopBadges: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  stockPill: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, backgroundColor: '#f8fafc', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  stockPillText: { color: C.inkSoft, fontSize: 11.5, fontWeight: '800' },
  productDetailTitle: { color: C.ink, fontSize: 22, fontWeight: '900', textAlign: 'right', lineHeight: 30 },
  nameEn: { color: C.muted, fontSize: 14, textAlign: 'right', writingDirection: 'ltr', marginTop: 4 },
  bigPrice: { color: C.primaryDark, fontSize: 23, fontWeight: '900', textAlign: 'right', marginTop: 10 },
  specRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', gap: 10 },
  specLabel: { color: C.muted, fontSize: 13, fontWeight: '700', textAlign: 'right' },
  specVal: { color: C.ink, fontSize: 13.5, fontWeight: '800', textAlign: 'left', flexShrink: 1 },
  detail: { color: C.ink, lineHeight: 23, textAlign: 'right', marginVertical: 3, fontSize: 13.5 },
  body: { color: C.inkSoft, lineHeight: 24, textAlign: 'right', fontSize: 14 },
  buyBar: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 20, padding: 12, marginTop: 8, borderWidth: 1, borderColor: '#edf2f7', ...shadow },
  stepperBox: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: '#f1f5f9', borderRadius: 13, padding: 4 },
  stepperBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  quantity: { fontSize: 16, fontWeight: '900', color: C.ink, minWidth: 22, textAlign: 'center' },
  cartHeaderRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  cartCountPill: { backgroundColor: C.primarySoft, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 5 },
  cartCountText: { color: C.primaryDark, fontSize: 12, fontWeight: '900' },
  cartItemCard: { backgroundColor: C.card, borderRadius: 20, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#edf2f7', ...shadow },
  cartItemTop: { flexDirection: 'row-reverse', gap: 12, alignItems: 'center' },
  cartThumbWrap: { width: 66, height: 66, borderRadius: 14, backgroundColor: '#f4f7fb', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cartThumb: { width: 62, height: 62, resizeMode: 'contain' },
  cartItemName: { color: C.ink, fontSize: 15, fontWeight: '900', textAlign: 'right', lineHeight: 21 },
  cartUnitPrice: { color: C.muted, fontSize: 12, textAlign: 'right', marginTop: 3 },
  cartLinePrice: { color: C.primaryDark, fontSize: 15.5, fontWeight: '900', textAlign: 'right', marginTop: 4 },
  trashBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  cartStepperRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  emptyCartCard: { backgroundColor: C.card, borderRadius: 24, padding: 26, alignItems: 'center', borderWidth: 1, borderColor: '#edf2f7', marginTop: 12, ...shadow },
  emptyCartIcon: { width: 78, height: 78, borderRadius: 26, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyCartTitle: { color: C.ink, fontSize: 19, fontWeight: '900', textAlign: 'center' },
  emptyCartSub: { color: C.muted, fontSize: 13.5, lineHeight: 22, textAlign: 'center', marginTop: 6, marginBottom: 16 },
  summaryPrice: { color: C.primaryDark, fontSize: 16, fontWeight: '900' },
  shippingHint: { color: C.muted, fontSize: 12.5, lineHeight: 20, textAlign: 'right', marginVertical: 10 },
  routeSummary: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.border },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.48)', justifyContent: 'center', padding: 20 },
  sheet: { backgroundColor: C.card, borderRadius: 22, padding: 20 },
});
