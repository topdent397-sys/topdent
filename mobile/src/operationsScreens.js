import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Image, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { BrandMark } from './brand';
import { ProvinceSelect } from './ui';
import { colors as C, shadow, softShadow, statusPalette } from './theme';
import { FadeInView, ScalePressable, SkeletonBox } from './motion';
import { imageUrls } from './domain.cjs';

const STATUS_LABELS = {
  new: 'جديد',
  pending: 'بانتظار المراجعة',
  pending_review: 'قيد المراجعة',
  approved: 'معتمد',
  preparing: 'قيد التجهيز',
  ready_for_delivery: 'جاهز للتوصيل',
  assigned_to_driver: 'مع السائق',
  in_delivery: 'قيد التوصيل',
  arrived: 'وصل للزبون',
  delivered: 'تم التسليم',
  completed: 'مكتمل',
  rejected: 'مرفوض',
  cancelled: 'ملغى',
  inactive: 'غير فعال',
};

const money = (value, currency = 'SYP') => `${Number(value ?? 0).toLocaleString('ar-SY')} ${currency === 'USD' ? '$' : 'ل.س'}`;

function Btn({ title, icon, onPress, secondary = false, danger = false, disabled = false }) {
  return (
    <ScalePressable
      disabled={disabled}
      onPress={onPress}
      style={[s.btn, secondary && s.btnSecondary, danger && s.btnDanger, disabled && s.btnDisabled]}
    >
      {icon ? <Ionicons name={icon} size={15} color={danger ? C.danger : secondary ? C.primaryDark : '#fff'} /> : null}
      <Text style={[s.btnText, secondary && s.btnSecondaryText, danger && s.btnDangerText]}>{title}</Text>
    </ScalePressable>
  );
}

function Field({ label: fieldLabel, value, onChangeText, multiline = false, keyboardType = 'default', icon }) {
  if (fieldLabel === 'المحافظة') {
    return <ProvinceSelect label="المحافظة" value={value} onChange={onChangeText} />;
  }
  return (
    <View style={s.fieldWrap}>
      <Text style={s.fieldLabel}>{fieldLabel}</Text>
      <View style={[s.inputRow, multiline && s.inputRowMultiline]}>
        {icon ? <Ionicons name={icon} size={18} color={C.primary} style={{ marginLeft: 8 }} /> : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          multiline={multiline}
          keyboardType={keyboardType}
          placeholderTextColor="#94a3b8"
          style={[s.input, multiline && s.multiline]}
        />
      </View>
    </View>
  );
}

export function CompanyProfileScreen() {
  const [form, setForm] = useState({
    companyName: '',
    phone: '',
    whatsapp: '',
    province: '',
    area: '',
    description: '',
    logoUrl: '',
    contactEmail: '',
    websiteUrl: '',
    dollarRate: '1',
  });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.get('/merchants/dashboard');
      const company = result.merchant || {};
      setForm({
        companyName: company.company_name || '',
        phone: company.phone || '',
        whatsapp: company.whatsapp || '',
        province: company.province || '',
        area: company.area || '',
        description: company.description || '',
        logoUrl: company.logo_url || '',
        contactEmail: company.contact_email || '',
        websiteUrl: company.website_url || '',
        dollarRate: String(company.dollar_rate || 1),
      });
    } catch (error) {
      Alert.alert('تعذر تحميل بيانات الشركة', errorText(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    if (!form.companyName.trim() || !form.phone.trim() || !form.province.trim() || !form.area.trim() || Number(form.dollarRate) <= 0) {
      return Alert.alert('بيانات ناقصة', 'أدخل اسم الشركة والهاتف والمحافظة والمنطقة وسعر الصرف.');
    }
    setBusy(true);
    try {
      await api.put('/merchants/profile', { ...form, dollarRate: Number(form.dollarRate), contactDetails: {} });
      Alert.alert('تم الحفظ', 'تم تحديث بيانات الشركة بنجاح.');
    } catch (error) {
      Alert.alert('تعذر الحفظ', errorText(error));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <SkeletonBox height={90} radius={20} style={{ marginBottom: 14 }} />
        <SkeletonBox height={260} radius={20} />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <FadeInView style={s.companyBanner}>
        <View style={s.companyLogoBox}>
          {form.logoUrl ? <Image source={{ uri: form.logoUrl }} style={s.companyLogoImg} /> : <BrandMark size={46} light />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.companyBannerTitle}>{form.companyName || 'بيانات الشركة'}</Text>
          <Text style={s.companyBannerSub}>حدّث معلومات التواصل وسعر الصرف الظاهر لزبائنك</Text>
        </View>
      </FadeInView>

      <FadeInView delay={70} style={s.card}>
        <Field label="اسم الشركة" icon="business-outline" value={form.companyName} onChangeText={(v) => set('companyName', v)} />
        <Field label="الهاتف" icon="call-outline" value={form.phone} onChangeText={(v) => set('phone', v)} keyboardType="phone-pad" />
        <Field label="واتساب" icon="logo-whatsapp" value={form.whatsapp} onChangeText={(v) => set('whatsapp', v)} keyboardType="phone-pad" />
        <Field label="المحافظة" value={form.province} onChangeText={(v) => set('province', v)} />
        <Field label="المنطقة" icon="location-outline" value={form.area} onChangeText={(v) => set('area', v)} />
        <Field label="الوصف" icon="document-text-outline" value={form.description} onChangeText={(v) => set('description', v)} multiline />
        <Field label="البريد التجاري" icon="mail-outline" value={form.contactEmail} onChangeText={(v) => set('contactEmail', v)} keyboardType="email-address" />
        <Field label="الموقع الإلكتروني" icon="globe-outline" value={form.websiteUrl} onChangeText={(v) => set('websiteUrl', v)} />
        <Field label="رابط الشعار" icon="image-outline" value={form.logoUrl} onChangeText={(v) => set('logoUrl', v)} />
        <Field label="سعر صرف الدولار الخاص بالشركة" icon="cash-outline" value={form.dollarRate} onChangeText={(v) => set('dollarRate', v)} keyboardType="decimal-pad" />
        <Btn title={busy ? 'جارٍ الحفظ…' : 'حفظ بيانات الشركة'} icon="checkmark-circle-outline" onPress={save} disabled={busy} />
      </FadeInView>
    </ScrollView>
  );
}

export function OperationsScreen({ user, navigation, route }) {
  const roles = user?.roles || [];
  const permissions = user?.permissions || [];
  const can = (permission) => Boolean(user?.isPlatformOwner || user?.hasGlobalScope || permissions.includes(permission));
  const isMerchant = user?.role === 'merchant' || roles.includes('company_manager') || roles.includes('company_admin');
  const isDriver = user?.role === 'driver' || roles.includes('platform_driver') || roles.includes('company_driver');

  const tabPermission = { overview: 'dashboard.view', orders: 'orders.view', products: 'products.view' };
  const allowed = (tab) => {
    const required = tabPermission[tab.id];
    return !required || can(required);
  };
  const baseTabs = [
    { id: 'overview', label: 'الرئيسية', icon: 'speedometer-outline' },
    { id: 'orders', label: 'الطلبات', icon: 'receipt-outline' },
    { id: 'products', label: 'المنتجات', icon: 'cube-outline' },
  ];
  const tabs = (isMerchant ? baseTabs : isDriver ? [{ id: 'overview', label: 'الرئيسية', icon: 'speedometer-outline' }, { id: 'orders', label: 'مهام التوصيل', icon: 'navigate-outline' }] : []).filter(allowed);

  const [active, setActive] = useState(allowed({ id: route?.params?.section }) ? (route?.params?.section || 'overview') : (tabs[0]?.id || 'overview'));
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [rejecting, setRejecting] = useState(null);
  const [error, setError] = useState('');

  const urls = useMemo(
    () => ({
      overview: isMerchant ? '/merchants/dashboard' : '/orders/driver/assignments',
      orders: isMerchant ? '/merchants/orders' : '/orders/driver/assignments',
      products: isMerchant ? '/merchants/products' : '',
    }),
    [isMerchant]
  );

  const load = useCallback(
    async (section = active) => {
      setLoading(true);
      setError('');
      try {
        const baseUrl = urls[section];
        if (!baseUrl) return;
        const params = new URLSearchParams(
          Object.entries({ status: statusFilter, search: query }).filter(([, value]) => value !== '' && value !== undefined && value !== null)
        );
        const result = await api.get(`${baseUrl}${baseUrl.includes('?') ? '&' : '?'}${params.toString()}`);
        setData((current) => ({ ...current, [section]: result }));
      } catch (e) {
        setError(errorText(e));
      } finally {
        setLoading(false);
      }
    },
    [active, statusFilter, query, urls]
  );

  useFocusEffect(useCallback(() => { load(active); }, [active, load]));

  const request = async (method, path, body) => {
    try {
      await api[method](path, body);
      Alert.alert('تم التحديث', 'تم حفظ التغيير بنجاح');
      load(active);
    } catch (e) {
      Alert.alert('تعذر التنفيذ', errorText(e));
    }
  };

  const source = data[active] || {};
  const merchantInfo = data.overview?.merchant || source.merchant || null;
  const list = source.orders || source.products || source.assignments || [];
  const visible = Array.isArray(list)
    ? list.filter((item) => (!query.trim() || JSON.stringify(item).toLowerCase().includes(query.trim().toLowerCase())) && (!statusFilter || item.status === statusFilter))
    : [];

  const orderStatusChips = [
    ['', 'الكل'],
    ['new', 'جديد'],
    ['pending_review', 'قيد المراجعة'],
    ['approved', 'معتمد'],
    ['preparing', 'قيد التجهيز'],
    ['ready_for_delivery', 'جاهز للتوصيل'],
    ['in_delivery', 'قيد التوصيل'],
    ['completed', 'مكتمل'],
  ];

  const productStatusChips = [
    ['', 'الكل'],
    ['approved', 'معتمد'],
    ['pending', 'بانتظار المراجعة'],
    ['rejected', 'مرفوض'],
    ['inactive', 'مخفي'],
  ];

  const renderRow = (item, index) => {
    const palette = statusPalette(item.status);
    const name = item.order_number || item.name || `عنصر ${index + 1}`;
    const thumb = active === 'products' ? imageUrls(item)[0] : null;
    const customerPhone = item.customer_phone || item.customer?.phone;

    return (
      <FadeInView key={item.id || index} delay={Math.min(index * 40, 220)} style={s.card}>
        <View style={s.rowTop}>
          {thumb ? <Image source={{ uri: thumb }} style={s.prodThumb} /> : null}
          <View style={s.flex}>
            <View style={s.rowHeader}>
              <Text style={s.rowTitle}>{name}</Text>
              <View style={[s.statusPill, { backgroundColor: palette.bg, borderColor: palette.border }]}>
                <Text style={[s.statusPillText, { color: palette.text }]}>{STATUS_LABELS[item.status] || item.status || '—'}</Text>
              </View>
            </View>
            {active === 'orders' ? (
              <>
                <Text style={s.muted}>العميل: {item.customer_name || item.customer?.full_name || '—'}</Text>
                {item.total != null && <Text style={s.priceText}>{money(item.total, item.currency)}</Text>}
              </>
            ) : (
              <>
                <Text style={s.priceText}>{money(item.price, item.currency)}</Text>
                <Text style={s.muted}>المخزون: {item.stock_quantity ?? 0} قطعة · {item.category || 'بدون تصنيف'}</Text>
                {item.rejection_reason ? <Text style={s.rejectNote}>سبب الرفض: {item.rejection_reason}</Text> : null}
              </>
            )}
          </View>
        </View>

        <View style={s.actions}>
          {active === 'orders' && can('orders.view') && (
            <Btn title="التفاصيل والمسار" icon="eye-outline" secondary onPress={() => navigation.navigate('OrderDetail', { id: item.id })} />
          )}
          {active === 'orders' && customerPhone && (
            <Btn title="اتصال" icon="call-outline" secondary onPress={() => Linking.openURL(`tel:${customerPhone}`).catch(() => {})} />
          )}
          {active === 'products' && can('products.update') && (
            <Btn title="تعديل المنتج" icon="create-outline" secondary onPress={() => navigation.navigate('Sell', { id: item.id })} />
          )}
          {active === 'orders' && !isDriver && item.status === 'new' && can('orders.review') && (
            <Btn title="بدء المراجعة" icon="search-outline" onPress={() => request('patch', `/platform/orders/${item.id}/status`, { status: 'pending_review' })} />
          )}
          {active === 'orders' && !isDriver && item.status === 'pending_review' && can('orders.approve') && (
            <Btn title="موافقة" icon="checkmark-outline" onPress={() => request('patch', `/platform/orders/${item.id}/status`, { status: 'approved' })} />
          )}
          {active === 'orders' && !isDriver && item.status === 'pending_review' && can('orders.reject') && (
            <Btn title="رفض" icon="close-outline" danger secondary onPress={() => setRejecting({ id: item.id, title: 'سبب رفض الطلب' })} />
          )}
          {active === 'orders' && !isDriver && item.status === 'approved' && can('orders.change_status') && (
            <Btn title="بدء التجهيز" icon="construct-outline" onPress={() => request('patch', `/platform/orders/${item.id}/status`, { status: 'preparing' })} />
          )}
          {active === 'orders' && !isDriver && item.status === 'preparing' && can('orders.change_status') && (
            <Btn title="جاهز للتوصيل" icon="cube-outline" onPress={() => request('patch', `/platform/orders/${item.id}/status`, { status: 'ready_for_delivery' })} />
          )}
        </View>
      </FadeInView>
    );
  };

  const rejectSubmit = async (reason) => {
    if (!rejecting) return;
    await request('patch', `/platform/orders/${rejecting.id}/status`, { status: 'rejected', reason });
    setRejecting(null);
  };

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load(active)} tintColor={C.primary} />}
    >
      {/* Executive Company Header */}
      <FadeInView style={s.heroHeader}>
        <View style={s.heroRow}>
          <View style={s.companyLogoBox}>
            {merchantInfo?.logo_url ? <Image source={{ uri: merchantInfo.logo_url }} style={s.companyLogoImg} /> : <BrandMark size={44} light />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.heroTitle}>{merchantInfo?.company_name || (isMerchant ? 'لوحة تحكم الشركة' : 'لوحة السائق')}</Text>
            <Text style={s.heroSub}>
              {merchantInfo?.province ? `${merchantInfo.province} · ${merchantInfo.area || ''}` : 'إدارة الطلبات والمنتجات وبيانات المتجر'}
            </Text>
          </View>
          {isMerchant && (
            <ScalePressable onPress={() => navigation.navigate('CompanyProfile')} style={s.settingsIconBtn}>
              <Ionicons name="settings-outline" size={20} color="#fff" />
            </ScalePressable>
          )}
        </View>
      </FadeInView>

      {/* Horizontal Pill Tabs */}
      <View style={s.tabBar}>
        {tabs.map((tab) => {
          const isActive = active === tab.id;
          return (
            <ScalePressable
              key={tab.id}
              onPress={() => { setActive(tab.id); setStatusFilter(''); setQuery(''); }}
              style={[s.tabBtn, isActive && s.tabBtnActive]}
            >
              <Ionicons name={tab.icon} size={17} color={isActive ? '#fff' : C.muted} />
              <Text style={[s.tabBtnText, isActive && s.tabBtnTextActive]}>{tab.label}</Text>
            </ScalePressable>
          );
        })}
      </View>

      {/* Search & Status Filters for Orders/Products */}
      {active !== 'overview' && (
        <View style={s.filtersWrap}>
          <View style={s.searchBox}>
            <Ionicons name="search-outline" size={18} color={C.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={active === 'orders' ? 'ابحث برقم الطلب أو اسم العميل…' : 'ابحث باسم المنتج أو التصنيف…'}
              placeholderTextColor="#94a3b8"
              style={s.searchInput}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')}>
                <Ionicons name="close-circle" size={18} color={C.muted} />
              </Pressable>
            ) : null}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsRow}>
            {(active === 'orders' ? orderStatusChips : productStatusChips).map(([val, text]) => {
              const selected = statusFilter === val;
              return (
                <ScalePressable key={val || 'all'} onPress={() => setStatusFilter(val)} style={[s.chip, selected && s.chipActive]}>
                  <Text style={[s.chipText, selected && s.chipTextActive]}>{text}</Text>
                </ScalePressable>
              );
            })}
          </ScrollView>
          {active === 'products' && isMerchant && (
            <Btn title="إضافة منتج جديد" icon="add-circle-outline" onPress={() => navigation.navigate('Sell')} />
          )}
        </View>
      )}

      {loading && !list.length && active !== 'overview' ? (
        <View style={{ gap: 12 }}>
          <SkeletonBox height={110} radius={18} />
          <SkeletonBox height={110} radius={18} />
        </View>
      ) : error ? (
        <Text style={s.error}>{error}</Text>
      ) : active === 'overview' ? (
        <Overview data={source} isMerchant={isMerchant} isDriver={isDriver} navigation={navigation} onJump={setActive} />
      ) : visible.length ? (
        visible.map(renderRow)
      ) : (
        <View style={s.emptyBox}>
          <Ionicons name={active === 'orders' ? 'receipt-outline' : 'cube-outline'} size={38} color={C.muted} />
          <Text style={s.empty}>لا توجد بيانات مطابقة ضمن هذا القسم حالياً.</Text>
        </View>
      )}

      <Modal visible={Boolean(rejecting)} transparent animationType="fade" onRequestClose={() => setRejecting(null)}>
        {rejecting ? <RejectForm title={rejecting.title} onSubmit={rejectSubmit} onClose={() => setRejecting(null)} /> : null}
      </Modal>
    </ScrollView>
  );
}

function Overview({ data, isMerchant, isDriver, navigation, onJump }) {
  const stats = data.stats || data;
  const cards = [
    ['إجمالي الطلبات', stats.orders || stats.totalOrders || data.orders?.length || data.assignments?.length || 0, 'receipt-outline', '#eff6ff', C.primary, 'orders'],
    ['طلبات جديدة', stats.newOrders || 0, 'sparkles-outline', '#fffbeb', '#d97706', 'orders'],
    ['قيد التجهيز والتوصيل', stats.inDelivery || stats.preparingOrders || 0, 'bicycle-outline', '#ecfdf5', '#059669', 'orders'],
    ['منتجات بانتظار الاعتماد', stats.pendingProducts || 0, 'hourglass-outline', '#fef2f2', '#e11d48', 'products'],
  ];

  return (
    <View style={{ gap: 14 }}>
      <View style={s.statsGrid}>
        {cards.map(([title, value, icon, bg, tint, target], idx) => (
          <FadeInView key={title} delay={idx * 45} style={s.statWrap}>
            <ScalePressable onPress={() => onJump(target)} style={s.statCard}>
              <View style={[s.statIcon, { backgroundColor: bg }]}>
                <Ionicons name={icon} size={20} color={tint} />
              </View>
              <Text style={s.stat}>{value}</Text>
              <Text style={s.statLabel}>{title}</Text>
            </ScalePressable>
          </FadeInView>
        ))}
      </View>

      <FadeInView delay={180} style={s.card}>
        <Text style={s.sectionTitle}>إجراءات سريعة</Text>
        <View style={s.quickGrid}>
          <Btn title="إدارة الطلبات" icon="receipt-outline" onPress={() => onJump('orders')} />
          {isMerchant && (
            <>
              <Btn title="إضافة منتج" icon="add-circle-outline" onPress={() => navigation.navigate('Sell')} />
              <Btn title="المنتجات" icon="cube-outline" secondary onPress={() => onJump('products')} />
              <Btn title="بيانات الشركة" icon="business-outline" secondary onPress={() => navigation.navigate('CompanyProfile')} />
            </>
          )}
          {isDriver && <Btn title="تحديث المهام" icon="refresh-outline" secondary onPress={() => onJump('orders')} />}
        </View>
        <Text style={s.body}>
          {isMerchant
            ? 'من هنا يمكنك متابعة الطلبات الجديدة وقبولها وتجهيزها للتوصيل، وإضافة منتجاتك وتحديث بيانات شركتك.'
            : 'تابع مهام التوصيل وحدّث حالتها من هذه اللوحة.'}
        </Text>
      </FadeInView>
    </View>
  );
}

function RejectForm({ title, onSubmit, onClose }) {
  const [reason, setReason] = useState('');
  return (
    <View style={s.rejectOverlay}>
      <View style={s.rejectCard}>
        <Text style={s.sectionTitle}>{title}</Text>
        <Field label="سبب الرفض" value={reason} onChangeText={setReason} multiline />
        <View style={s.actions}>
          <Btn title="تأكيد الرفض" danger onPress={() => reason.trim() && onSubmit(reason.trim())} disabled={!reason.trim()} />
          <Btn title="إلغاء" secondary onPress={onClose} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 18, paddingBottom: 48 },
  heroHeader: {
    backgroundColor: C.primaryDark,
    borderRadius: 22,
    padding: 16,
    marginBottom: 14,
    ...softShadow,
  },
  heroRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  companyBanner: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#edf2f7',
    ...shadow,
  },
  companyLogoBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  companyLogoImg: { width: 46, height: 46, resizeMode: 'contain' },
  companyBannerTitle: { color: C.ink, fontSize: 18, fontWeight: '900', textAlign: 'right' },
  companyBannerSub: { color: C.muted, fontSize: 12.5, textAlign: 'right', marginTop: 3 },
  heroTitle: { color: '#fff', fontSize: 19, fontWeight: '900', textAlign: 'right' },
  heroSub: { color: '#dbeafe', fontSize: 12.5, textAlign: 'right', marginTop: 3 },
  settingsIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row-reverse',
    backgroundColor: '#e2e8f0',
    borderRadius: 16,
    padding: 4,
    gap: 4,
    marginBottom: 14,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 11,
    borderRadius: 13,
  },
  tabBtnActive: { backgroundColor: C.primary, ...softShadow },
  tabBtnText: { color: C.muted, fontWeight: '800', fontSize: 13 },
  tabBtnTextActive: { color: '#fff', fontWeight: '900' },
  filtersWrap: { marginBottom: 12, gap: 10 },
  searchBox: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, minHeight: 46, textAlign: 'right', color: C.ink, fontSize: 14 },
  chipsRow: { flexDirection: 'row-reverse', gap: 7, paddingVertical: 2 },
  chip: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 99,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  chipActive: { backgroundColor: C.primarySoft, borderColor: C.primary },
  chipText: { color: C.muted, fontSize: 12, fontWeight: '800' },
  chipTextActive: { color: C.primaryDark, fontWeight: '900' },
  statsGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 },
  statWrap: { width: '48%', flexGrow: 1 },
  statCard: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: '#edf2f7',
    alignItems: 'flex-end',
    ...shadow,
  },
  statIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  stat: { color: C.ink, fontSize: 26, fontWeight: '900', textAlign: 'right' },
  statLabel: { color: C.muted, fontSize: 12, fontWeight: '700', textAlign: 'right', marginTop: 3 },
  card: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#edf2f7',
    ...shadow,
  },
  rowTop: { flexDirection: 'row-reverse', gap: 12, alignItems: 'center' },
  prodThumb: { width: 60, height: 60, borderRadius: 14, backgroundColor: C.bg },
  rowHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1 },
  rowTitle: { flex: 1, color: C.ink, fontSize: 15.5, fontWeight: '900', textAlign: 'right' },
  statusPill: { borderWidth: 1, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  priceText: { color: C.primaryDark, fontSize: 15.5, fontWeight: '900', textAlign: 'right', marginTop: 5 },
  muted: { color: C.muted, textAlign: 'right', fontSize: 12.5, marginTop: 4 },
  rejectNote: { color: C.danger, textAlign: 'right', fontSize: 12, marginTop: 5, fontWeight: '700' },
  body: { color: C.inkSoft, textAlign: 'right', lineHeight: 22, fontSize: 13, marginTop: 12 },
  sectionTitle: { color: C.ink, fontSize: 17, fontWeight: '900', textAlign: 'right', marginBottom: 10 },
  quickGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  btn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: C.primary,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  btnSecondary: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder },
  btnDanger: { backgroundColor: C.dangerSoft, borderColor: '#fecaca', borderWidth: 1 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  btnSecondaryText: { color: C.primaryDark },
  btnDangerText: { color: C.danger },
  btnDisabled: { opacity: 0.5 },
  fieldWrap: { marginBottom: 13 },
  fieldLabel: { color: C.ink, fontWeight: '800', fontSize: 13, textAlign: 'right', marginBottom: 6 },
  inputRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#fafcff',
    borderWidth: 1.2,
    borderColor: C.border,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  inputRowMultiline: { alignItems: 'flex-start', paddingTop: 8 },
  input: { flex: 1, color: C.ink, textAlign: 'right', fontSize: 14.5, paddingVertical: 11, minHeight: 46 },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
  rejectOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 18 },
  rejectCard: { backgroundColor: '#fff', borderRadius: 22, padding: 18 },
  error: { color: C.danger, textAlign: 'right', paddingVertical: 20, fontWeight: '700' },
  emptyBox: { alignItems: 'center', paddingVertical: 42, gap: 8 },
  empty: { color: C.muted, textAlign: 'center', fontSize: 14, fontWeight: '700' },
});
