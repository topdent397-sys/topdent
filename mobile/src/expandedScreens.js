import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { BrandMark } from './brand';
import { accessFor } from './domain.cjs';
import { ProvinceSelect } from './ui';
import { colors, shadow, softShadow } from './theme';
import { FadeInView, ScalePressable, SkeletonBox } from './motion';

const money = (value, currency = 'SYP') => `${Number(value || 0).toLocaleString('ar-SY')} ${currency === 'USD' ? '$' : 'ل.س'}`;
const imageOf = (value) => value?.image_url || value?.imageUrl || value?.url || (typeof value === 'string' ? value : null);

function Button({ title, icon, onPress, secondary = false, danger = false, disabled = false }) {
  return (
    <ScalePressable disabled={disabled} onPress={onPress} style={[s.button, secondary && s.secondary, danger && s.danger, disabled && s.disabled]}>
      {icon ? <Ionicons name={icon} size={17} color={danger ? colors.danger : secondary ? colors.primaryDark : '#fff'} /> : null}
      <Text style={[s.buttonText, secondary && s.secondaryText, danger && s.dangerText]}>{title}</Text>
    </ScalePressable>
  );
}

function Field({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType = 'default', multiline = false }) {
  if (label === 'المحافظة') return <ProvinceSelect value={value} onChange={onChangeText} />;
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        multiline={multiline}
        style={[s.input, multiline && s.multiline]}
      />
    </View>
  );
}

function Screen({ title, subtitle, children }) {
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <FadeInView style={s.screenHeader}>
        <View style={s.brandRow}>
          <BrandMark size={34} light />
          <Text style={s.brand}>TopDent</Text>
        </View>
        <Text style={s.title}>{title}</Text>
        {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
      </FadeInView>
      {children}
    </ScrollView>
  );
}

function ItemCard({ children, onPress, delay = 0 }) {
  if (onPress) {
    return (
      <FadeInView delay={delay}>
        <ScalePressable onPress={onPress} style={s.card}>{children}</ScalePressable>
      </FadeInView>
    );
  }
  return <FadeInView delay={delay} style={s.card}>{children}</FadeInView>;
}

export function MoreMenu({ navigation, user }) {
  const access = accessFor(user);
  const links = [
    ['Favorites', 'المفضلة', 'المنتجات المحفوظة للرجوع إليها', 'heart-outline', '#fef2f2', '#e11d48'],
    ['Offers', 'العروض والخصومات', 'أحدث عروض الشركات النشطة', 'pricetag-outline', '#fffbeb', '#d97706'],
    ['Rentals', 'استئجار الأدوات', 'معدات وطلبات الإيجار المتاحة', 'repeat-outline', '#ecfdf5', '#059669'],
    ['Notifications', 'الإشعارات', 'تابع تنبيهات طلباتك وحسابك', 'notifications-outline', '#f0f9ff', '#0284c7'],
    ...(user
      ? [
          ['Profile', 'الملف الشخصي', 'تعديل بياناتك وكلمة المرور', 'person-outline', '#eff6ff', colors.primary],
          [
            'Dashboard',
            access.driver ? 'مهام التوصيل' : access.company ? 'لوحة الشركة' : 'طلباتي ومنتجاتي',
            access.driver ? 'قسم التوصيل والخريطة المباشرة' : access.company ? 'إدارة الطلبات والمنتجات' : 'متابعة الطلبات والمنتجات المعروضة',
            access.driver ? 'navigate-outline' : access.company ? 'briefcase-outline' : 'receipt-outline',
            '#eff6ff',
            colors.primaryDark,
          ],
        ]
      : []),
    ...(access.company ? [['CompanyProfile', 'بيانات الشركة', 'تحديث معلومات المتجر وسعر الصرف', 'business-outline', '#ecfdf5', '#059669']] : []),
    ['MerchantRegister', 'تسجيل شركة أو متجر', 'قدّم طلب انضمام شركتك إلى TopDent', 'storefront-outline', '#eef2ff', '#4f46e5'],
  ];

  return (
    <Screen title="المزيد" subtitle={user ? `مرحباً ${user.fullName || user.full_name || user.email}` : 'كل خدمات TopDent في مكان واحد'}>
      {links.map(([route, label, desc, icon, bg, tint], idx) => (
        <ItemCard key={route} delay={Math.min(idx * 40, 240)} onPress={() => navigation.navigate(route)}>
          <View style={s.menuRow}>
            <View style={[s.menuIcon, { backgroundColor: bg }]}>
              <Ionicons name={icon} size={21} color={tint} />
            </View>
            <View style={s.menuText}>
              <Text style={s.cardTitle}>{label}</Text>
              <Text style={s.muted}>{desc}</Text>
            </View>
            <Ionicons name="chevron-back" size={19} color={colors.muted} />
          </View>
        </ItemCard>
      ))}
      {!user && <Button title="تسجيل الدخول أو إنشاء حساب" icon="log-in-outline" onPress={() => navigation.navigate('Auth')} />}
    </Screen>
  );
}

export function Favorites({ navigation }) {
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(true);
  const load = async () => {
    setBusy(true);
    try {
      const r = await api.get('/mobile/favorites');
      setItems(r.favorites || r.products || []);
    } catch (e) {
      Alert.alert('تعذر التحميل', errorText(e));
    } finally {
      setBusy(false);
    }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  return (
    <Screen title="المفضلة" subtitle="منتجاتك المحفوظة للعودة إليها لاحقاً">
      {busy ? (
        <View style={{ gap: 10 }}><SkeletonBox height={96} /><SkeletonBox height={96} /></View>
      ) : items.length ? (
        items.map((entry, idx) => {
          const product = entry.product || entry;
          return (
            <ItemCard key={product.id} delay={idx * 40} onPress={() => navigation.navigate('Product', { id: product.id })}>
              <View style={s.row}>
                {imageOf(product.images?.[0]) ? (
                  <Image source={{ uri: imageOf(product.images?.[0]) }} style={s.thumb} />
                ) : (
                  <View style={s.thumbPlaceholder}><BrandMark size={44} light /></View>
                )}
                <View style={s.flex}>
                  <Text style={s.cardTitle}>{product.name}</Text>
                  <Text style={s.muted}>{product.merchant?.company_name || product.company_name || 'منتج أسنان'}</Text>
                  <Text style={s.price}>{money(product.price, product.currency)}</Text>
                </View>
                <Pressable
                  onPress={async () => {
                    try { await api.delete(`/favorites/${product.id}`); load(); } catch (e) { Alert.alert('تعذر الحذف', errorText(e)); }
                  }}
                  style={s.removeBtn}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </Pressable>
              </View>
            </ItemCard>
          );
        })
      ) : (
        <View style={s.emptyBox}>
          <Ionicons name="heart-outline" size={42} color={colors.muted} />
          <Text style={s.empty}>لا توجد منتجات محفوظة في المفضلة بعد.</Text>
        </View>
      )}
    </Screen>
  );
}

export function Offers({ navigation }) {
  const [offers, setOffers] = useState([]);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    api.get('/catalog/offers').then((r) => setOffers(r.offers || [])).catch(() => setOffers([])).finally(() => setBusy(false));
  }, []);

  return (
    <Screen title="العروض والخصومات" subtitle="اكتشف أحدث عروض الشركات المعتمدة">
      {busy ? (
        <View style={{ gap: 10 }}><SkeletonBox height={115} /><SkeletonBox height={115} /></View>
      ) : offers.length ? (
        offers.map((offer, idx) => (
          <ItemCard key={offer.id} delay={idx * 45} onPress={() => navigation.navigate('OfferDetail', { id: offer.id })}>
            <View style={s.offerBadge}>
              <Ionicons name="pricetag" size={12} color="#b45309" />
              <Text style={s.offerBadgeText}>عرض نشط</Text>
            </View>
            <Text style={s.cardTitle}>{offer.title}</Text>
            <Text style={s.body}>{offer.description || 'خصم مميز من TopDent'}</Text>
            <Text style={s.link}>عرض التفاصيل والمنتجات ‹</Text>
          </ItemCard>
        ))
      ) : (
        <View style={s.emptyBox}>
          <Ionicons name="pricetag-outline" size={42} color={colors.muted} />
          <Text style={s.empty}>لا توجد عروض نشطة حالياً.</Text>
        </View>
      )}
    </Screen>
  );
}

export function OfferDetail({ route, navigation }) {
  const [offer, setOffer] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get(`/catalog/offers/${route.params.id}`).then(setOffer).catch((e) => setError(errorText(e, 'العرض غير متاح')));
  }, [route.params.id]);

  if (error) return <Screen title="العرض"><Text style={s.error}>{error}</Text></Screen>;
  if (!offer) return <Screen title="العرض"><SkeletonBox height={140} /></Screen>;
  const links = offer.products || offer.offerProducts || [];

  return (
    <Screen title={offer.title} subtitle="تفاصيل العرض">
      <ItemCard>
        <Text style={s.body}>{offer.description || 'استفد من العرض قبل انتهائه.'}</Text>
        {offer.ends_at && <Text style={s.muted}>ينتهي: {offer.ends_at}</Text>}
      </ItemCard>
      <Text style={s.section}>المنتجات المرتبطة</Text>
      {links.filter((x) => x.product).map((x, idx) => (
        <ItemCard key={x.product.id} delay={idx * 40} onPress={() => navigation.navigate('Product', { id: x.product.id })}>
          <Text style={s.cardTitle}>{x.product.name}</Text>
          <Text style={s.price}>{money(x.product.price, x.product.currency)}</Text>
        </ItemCard>
      ))}
      <Button title="العودة إلى العروض" secondary onPress={() => navigation.goBack()} />
    </Screen>
  );
}

export function RentalsScreen() {
  const [rentals, setRentals] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ startDate: '', endDate: '', phone: '', whatsapp: '', province: '', notes: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/rentals').then((r) => setRentals(r.rentals || [])).catch(() => setRentals([]));
    api.get('/users/me')
      .then((u) => setForm((current) => ({ ...current, phone: current.phone || u.phone || '', whatsapp: current.whatsapp || u.whatsapp || '', province: current.province || u.province || '' })))
      .catch(() => {});
  }, []);

  const submit = async () => {
    if (!form.startDate || !form.endDate || !form.phone.trim() || !form.province.trim()) {
      return Alert.alert('بيانات ناقصة', 'أدخل تاريخ البداية والنهاية ورقم الهاتف والمحافظة.');
    }
    setBusy(true);
    try {
      await api.post('/rentals/requests', { rentalId: selected.id, ...form });
      Alert.alert('تم إرسال الطلب', 'سيتم التواصل معك بعد مراجعة طلب الإيجار');
      setSelected(null);
    } catch (e) {
      Alert.alert('تعذر إرسال الطلب', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="استئجار الأدوات" subtitle="معدات متاحة للإيجار من شركات موثوقة">
      {rentals.length ? (
        rentals.map((rental, idx) => (
          <ItemCard key={rental.id} delay={idx * 45} onPress={() => setSelected(rental)}>
            <Text style={s.cardTitle}>{rental.product?.name || rental.name}</Text>
            <Text style={s.muted}>{rental.product?.merchant?.company_name || 'شركة TopDent'}</Text>
            <Text style={s.price}>اليوم: {money(rental.daily_rate || rental.dailyPrice)} · الأسبوع: {money(rental.weekly_rate || rental.weeklyPrice)}</Text>
            <Text style={s.body}>التأمين: {money(rental.deposit_amount || rental.deposit)}</Text>
            <Text style={s.link}>طلب استئجار الآن ‹</Text>
          </ItemCard>
        ))
      ) : (
        <View style={s.emptyBox}>
          <Ionicons name="repeat-outline" size={42} color={colors.muted} />
          <Text style={s.empty}>لا توجد أدوات إيجار منشورة حالياً.</Text>
        </View>
      )}
      {selected && (
        <FadeInView style={s.modal}>
          <Text style={s.modalTitle}>طلب إيجار: {selected.product?.name || selected.name}</Text>
          <Field label="تاريخ البداية" value={form.startDate} onChangeText={(v) => setForm({ ...form, startDate: v })} placeholder="YYYY-MM-DD" />
          <Field label="تاريخ النهاية" value={form.endDate} onChangeText={(v) => setForm({ ...form, endDate: v })} placeholder="YYYY-MM-DD" />
          <Field label="رقم الهاتف" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v.replace(/[^0-9+]/g, '') })} keyboardType="phone-pad" />
          <Field label="رقم واتساب (اختياري)" value={form.whatsapp} onChangeText={(v) => setForm({ ...form, whatsapp: v.replace(/[^0-9+]/g, '') })} keyboardType="phone-pad" />
          <Field label="المحافظة" value={form.province} onChangeText={(v) => setForm({ ...form, province: v })} placeholder="المحافظة" />
          <Field label="ملاحظات" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} multiline />
          <Button title={busy ? 'جارٍ الإرسال…' : 'إرسال طلب الإيجار'} icon="send-outline" onPress={submit} disabled={busy} />
          <Button title="إلغاء" secondary onPress={() => setSelected(null)} />
        </FadeInView>
      )}
    </Screen>
  );
}

export function ProfileScreen({ onLogout }) {
  const [form, setForm] = useState({ fullName: '', phone: '', whatsapp: '', province: '', area: '', address: '', universityClinic: '' });
  const [password, setPassword] = useState({ currentPassword: '', password: '', passwordConfirmation: '' });
  const [busy, setBusy] = useState(false);

  const load = () =>
    api.get('/users/me')
      .then((u) => setForm({ fullName: u.full_name || '', phone: u.phone || '', whatsapp: u.whatsapp || '', province: u.province || '', area: u.area || '', address: u.address || '', universityClinic: u.university_clinic || '' }))
      .catch((e) => Alert.alert('تعذر التحميل', errorText(e)));

  useFocusEffect(useCallback(() => { load(); }, []));

  const save = async () => {
    setBusy(true);
    try {
      await api.put('/users/me', form);
      Alert.alert('تم الحفظ', 'تم تحديث بيانات الملف الشخصي بنجاح');
    } catch (e) {
      Alert.alert('تعذر الحفظ', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    setBusy(true);
    try {
      await api.post('/auth/change-password', password);
      setPassword({ currentPassword: '', password: '', passwordConfirmation: '' });
      Alert.alert('تم التحديث', 'تم تغيير كلمة المرور بنجاح');
    } catch (e) {
      Alert.alert('تعذر تغيير كلمة المرور', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const disable = () =>
    Alert.alert('تعطيل الحساب', 'هل تريد تعطيل حسابك؟', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'تعطيل',
        style: 'destructive',
        onPress: async () => {
          try { await api.post('/auth/disable-account'); onLogout(); } catch (e) { Alert.alert('تعذر التعطيل', errorText(e)); }
        },
      },
    ]);

  return (
    <Screen title="الملف الشخصي" subtitle="بياناتك الشخصية وإعدادات الأمان">
      <ItemCard>
        <Field label="الاسم الكامل" value={form.fullName} onChangeText={(v) => setForm({ ...form, fullName: v })} />
        <Field label="الهاتف" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} keyboardType="phone-pad" />
        <Field label="واتساب" value={form.whatsapp} onChangeText={(v) => setForm({ ...form, whatsapp: v })} keyboardType="phone-pad" />
        <Field label="المحافظة" value={form.province} onChangeText={(v) => setForm({ ...form, province: v })} />
        <Field label="المنطقة" value={form.area} onChangeText={(v) => setForm({ ...form, area: v })} />
        <Field label="العنوان" value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} />
        <Button title={busy ? 'جارٍ الحفظ…' : 'حفظ التعديلات'} icon="checkmark-circle-outline" onPress={save} disabled={busy} />
      </ItemCard>

      <ItemCard delay={80}>
        <Text style={s.section}>تغيير كلمة المرور</Text>
        <Field label="كلمة المرور الحالية" value={password.currentPassword} onChangeText={(v) => setPassword({ ...password, currentPassword: v })} secureTextEntry />
        <Field label="كلمة المرور الجديدة" value={password.password} onChangeText={(v) => setPassword({ ...password, password: v })} secureTextEntry />
        <Field label="تأكيد كلمة المرور" value={password.passwordConfirmation} onChangeText={(v) => setPassword({ ...password, passwordConfirmation: v })} secureTextEntry />
        <Button title="تحديث كلمة المرور" icon="lock-closed-outline" secondary onPress={changePassword} disabled={busy} />
      </ItemCard>

      <Button title="تعطيل الحساب" icon="alert-circle-outline" danger secondary onPress={disable} />
    </Screen>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.post('/auth/forgot-password', { email });
      Alert.alert('تم الإرسال', r.message || 'تحقق من بريدك الإلكتروني');
    } catch (e) {
      Alert.alert('تعذر الإرسال', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="استعادة كلمة المرور" subtitle="أدخل بريدك الإلكتروني لإرسال رابط استعادة آمن">
      <ItemCard>
        <Field label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="name@example.com" />
        <Button title={busy ? 'جارٍ الإرسال…' : 'إرسال رابط الاستعادة'} icon="mail-outline" onPress={submit} disabled={busy} />
      </ItemCard>
    </Screen>
  );
}

export function NotificationsScreen() {
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(true);

  const load = () => {
    setBusy(true);
    api.get('/users/notifications?limit=100')
      .then((r) => setItems(r.notifications || []))
      .catch((e) => Alert.alert('تعذر التحميل', errorText(e)))
      .finally(() => setBusy(false));
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const read = async (item) => {
    if (item.is_read) return;
    try {
      await api.patch(`/users/notifications/${item.id}/read`);
      setItems((current) => current.map((x) => (x.id === item.id ? { ...x, is_read: true } : x)));
    } catch {}
  };

  return (
    <Screen title="الإشعارات" subtitle="آخر تحديثات طلباتك وحسابك">
      {busy ? (
        <View style={{ gap: 10 }}><SkeletonBox height={90} /><SkeletonBox height={90} /></View>
      ) : items.length ? (
        items.map((item, idx) => (
          <ItemCard key={item.id} delay={Math.min(idx * 35, 220)} onPress={() => read(item)}>
            <View style={!item.is_read && s.unread}>
              <View style={s.notifHeader}>
                <Text style={s.cardTitle}>{item.title}</Text>
                {!item.is_read && <View style={s.unreadDot} />}
              </View>
              <Text style={s.body}>{item.message}</Text>
              <Text style={s.muted}>{item.created_at || ''}</Text>
            </View>
          </ItemCard>
        ))
      ) : (
        <View style={s.emptyBox}>
          <Ionicons name="notifications-off-outline" size={42} color={colors.muted} />
          <Text style={s.empty}>لا توجد إشعارات حالياً.</Text>
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 18, paddingBottom: 44 },
  screenHeader: { marginBottom: 14 },
  brandRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginBottom: 6 },
  brand: { color: colors.primary, fontSize: 17, fontWeight: '900', textAlign: 'right' },
  title: { color: colors.ink, fontSize: 25, fontWeight: '900', textAlign: 'right' },
  subtitle: { color: colors.muted, fontSize: 13.5, textAlign: 'right', marginTop: 4 },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#edf2f7', ...shadow },
  cardTitle: { color: colors.ink, fontSize: 16, fontWeight: '900', textAlign: 'right' },
  body: { color: colors.inkSoft, lineHeight: 23, textAlign: 'right', marginTop: 6, fontSize: 13.5 },
  muted: { color: colors.muted, fontSize: 12.5, textAlign: 'right', marginTop: 4 },
  price: { color: colors.primaryDark, fontSize: 15.5, fontWeight: '900', textAlign: 'right', marginTop: 6 },
  button: { flexDirection: 'row-reverse', gap: 8, backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10, ...softShadow },
  secondary: { backgroundColor: colors.primarySoft, borderWidth: 1.2, borderColor: colors.primaryBorder, shadowOpacity: 0, elevation: 0 },
  danger: { backgroundColor: colors.dangerSoft, borderColor: '#fecaca', borderWidth: 1, shadowOpacity: 0, elevation: 0 },
  buttonText: { color: '#fff', fontWeight: '900', fontSize: 14.5 },
  secondaryText: { color: colors.primaryDark },
  dangerText: { color: colors.danger },
  disabled: { opacity: 0.5 },
  field: { marginBottom: 12 },
  label: { color: colors.ink, fontWeight: '800', fontSize: 13, textAlign: 'right', marginBottom: 6 },
  input: { backgroundColor: '#fafcff', borderColor: colors.border, borderWidth: 1.2, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 12, color: colors.ink, textAlign: 'right', fontSize: 14.5 },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  emptyBox: { alignItems: 'center', paddingVertical: 44, gap: 8 },
  empty: { color: colors.muted, textAlign: 'center', fontSize: 14, fontWeight: '700' },
  row: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  thumb: { width: 70, height: 70, borderRadius: 14, backgroundColor: colors.bg },
  thumbPlaceholder: { width: 70, height: 70, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#eff6ff' },
  removeBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  menuRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  menuIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  menuText: { flex: 1 },
  link: { color: colors.primary, fontWeight: '900', textAlign: 'right', marginTop: 10, fontSize: 13.5 },
  offerBadge: { alignSelf: 'flex-end', flexDirection: 'row-reverse', alignItems: 'center', gap: 4, backgroundColor: '#fffbeb', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, marginBottom: 8 },
  offerBadgeText: { color: '#b45309', fontSize: 11, fontWeight: '900' },
  section: { color: colors.ink, fontSize: 18, fontWeight: '900', textAlign: 'right', marginBottom: 12 },
  error: { color: colors.danger, textAlign: 'right', paddingVertical: 20, fontWeight: '700' },
  modal: { backgroundColor: '#fff', borderRadius: 22, padding: 18, marginTop: 14, borderWidth: 1, borderColor: colors.primaryBorder, ...shadow },
  modalTitle: { color: colors.ink, fontSize: 17, fontWeight: '900', textAlign: 'right', marginBottom: 12 },
  unread: { backgroundColor: '#eff6ff', margin: -16, padding: 16, borderRadius: 20 },
  notifHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  unreadDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.primary },
});
