import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors, shadow, softShadow } from './theme';
import { FadeInView, ScalePressable, SkeletonBox } from './motion';
import { LocationPickerCard } from './MapboxView';
import { accessFor, imageUrls, listingPayload, validateListing } from './domain.cjs';

const initial = {
  name: '',
  nameEn: '',
  description: '',
  category: '',
  condition: 'new',
  price: '',
  currency: 'SYP',
  stockQuantity: '1',
  manufacturer: '',
  countryOfOrigin: '',
  defects: '',
  usageDurationMonths: '',
  sellerUniversity: '',
  sellerName: '',
  sellerPhone: '',
  sellerWhatsapp: '',
  sellerProvince: '',
  pickupLocation: null,
  deliveryInsideProvince: true,
  deliveryOutsideProvince: true,
  sellerDeclaration: false,
  platformFeeAccepted: false,
  metadata: {},
};

function Field({ label, value, onChange, numeric = false, multiline = false }) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        multiline={multiline}
        placeholderTextColor="#94a3b8"
        style={[s.input, multiline && s.multiline]}
      />
    </View>
  );
}

function Choice({ label, icon, active, onPress }) {
  return (
    <ScalePressable accessibilityState={{ selected: active }} onPress={onPress} style={[s.choice, active && s.active]}>
      {icon ? <Ionicons name={icon} size={16} color={active ? colors.primaryDark : colors.muted} /> : null}
      <Text style={[s.choiceText, active && s.choiceTextActive]}>{label}</Text>
    </ScalePressable>
  );
}

export default function ListingScreen({ route, navigation, user }) {
  const id = route.params?.id;
  const [form, setForm] = useState(initial);
  const [images, setImages] = useState([]);
  const [categories, setCategories] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploaded, setUploaded] = useState({});
  const sending = useRef(false);
  const company = accessFor(user).company;
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    let alive = true;
    Promise.all([
      api.get('/users/me'),
      api.get('/catalog/categories'),
      id ? api.get(`/mobile/listings/${id}`) : null,
      company ? api.get('/merchants/dashboard') : null,
    ])
      .then(([u, c, p, merchantData]) => {
        if (!alive) return;
        setCategories(c.categories || []);
        const contact = p?.metadata?.seller_contact || {};
        const merchant = merchantData?.merchant || {};
        setForm({
          ...initial,
          category: p?.category || c.categories?.[0]?.name || '',
          sellerName: contact.name || merchant.company_name || u.full_name || '',
          sellerPhone: contact.phone || merchant.phone || u.phone || '',
          sellerWhatsapp: contact.whatsapp || merchant.whatsapp || u.whatsapp || '',
          sellerProvince: p?.seller_province || u.province || '',
          ...(p
            ? {
                name: p.name || '',
                nameEn: p.name_en || '',
                description: p.description || '',
                condition: p.condition,
                price: String(p.price),
                currency: p.currency,
                stockQuantity: String(p.stock_quantity),
                manufacturer: p.manufacturer || '',
                countryOfOrigin: p.country_of_origin || '',
                defects: p.defects || '',
                usageDurationMonths: String(p.usage_duration_months ?? ''),
                sellerUniversity: p.seller_university || '',
                deliveryInsideProvince: p.delivery_inside_province !== false,
                deliveryOutsideProvince: p.delivery_outside_province !== false,
                pickupLocation: p.metadata?.pickup_location || null,
                sellerDeclaration: Boolean(p.seller_declaration),
                platformFeeAccepted: Boolean(p.platform_fee_accepted),
                metadata: p.metadata || {},
              }
            : {}),
        });
        if (p) setImages(imageUrls(p).map((uri) => ({ uri, remote: true })));
      })
      .catch((e) => alive && setError(errorText(e)))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [id, company]);

  const pick = async (camera = false) => {
    if (images.length >= 10) return;
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          return Alert.alert('صلاحية الكاميرا', 'اسمح باستخدام الكاميرا لإضافة صورة.', [
            { text: 'إلغاء', style: 'cancel' },
            ...(!permission.canAskAgain ? [{ text: 'الإعدادات', onPress: () => Linking.openSettings().catch(() => {}) }] : []),
          ]);
        }
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10 - images.length, quality: 0.8 });
      if (!result.canceled) {
        const assets = result.assets || [];
        if (assets.some((a) => a.fileSize > 8 * 1024 * 1024)) return Alert.alert('حجم الصورة كبير', 'الحد الأقصى للصورة 8 ميغابايت.');
        setImages((current) => [...current, ...assets].filter((asset, i, all) => all.findIndex((a) => a.uri === asset.uri) === i).slice(0, 10));
      }
    } catch (e) {
      Alert.alert('تعذر إضافة الصورة', errorText(e));
    }
  };

  const submit = async () => {
    if (sending.current) return;
    const validation = validateListing(form, images.length);
    if (validation) return Alert.alert('راجع البيانات', validation);
    if (!form.pickupLocation || !Number.isFinite(Number(form.pickupLocation.lat)) || !Number.isFinite(Number(form.pickupLocation.lng))) {
      return Alert.alert('موقع المنتج مطلوب', 'يرجى تحديد موقع المنتج عبر مشاركة الموقع الحالي أو تحديده على الخريطة.');
    }
    sending.current = true;
    setBusy(true);
    try {
      const urls = [];
      for (const asset of images) {
        if (asset.remote) { urls.push(asset.uri); continue; }
        if (uploaded[asset.uri]) { urls.push(uploaded[asset.uri]); continue; }
        const data = new FormData();
        const mime = asset.mimeType || 'image/jpeg';
        data.append('file', { uri: asset.uri, type: mime, name: asset.fileName || `product.${mime.split('/')[1] || 'jpg'}` });
        const result = await api.post('/upload/image', data, { headers: { 'Content-Type': 'multipart/form-data' } });
        if (!result.file?.url) throw new Error('لم يكتمل حفظ الصورة. أعد المحاولة.');
        urls.push(result.file.url);
        setUploaded((old) => ({ ...old, [asset.uri]: result.file.url }));
      }
      const payload = listingPayload(form, urls);
      const result = id
        ? await api.put(`/mobile/listings/${id}`, payload)
        : await api.post(company ? '/products' : '/users/listings', payload);
      Alert.alert('تم الإرسال للمراجعة', result.message || 'سيظهر المنتج بعد موافقة الإدارة.', [
        { text: 'حسناً', onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      Alert.alert('تعذر إرسال المنتج', errorText(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  if (loading || error) {
    return (
      <View style={s.content}>
        {error ? <Text style={s.errorText}>{error}</Text> : <View style={{ gap: 12 }}><SkeletonBox height={120} /><SkeletonBox height={220} /></View>}
      </View>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Text style={s.title}>{id ? 'تعديل المنتج' : 'عرض منتج للبيع'}</Text>
      <Text style={s.hint}>تراجع إدارة TopDent المنتجات والتعديلات قبل نشرها لضمان الجودة. بيانات التواصل خاصة بفريق التوصيل.</Text>

      <FadeInView style={s.card}>
        <View style={s.stepHeader}>
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>1</Text></View>
          <Text style={s.cardTitle}>حالة ومعلومات المنتج</Text>
        </View>
        <View style={s.row}>
          {[
            ['new', 'جديد', 'checkmark-circle-outline'],
            ['used', 'مستعمل', 'repeat-outline'],
          ].map(([v, label, icon]) => (
            <Choice key={v} label={label} icon={icon} active={form.condition === v} onPress={() => set('condition', v)} />
          ))}
        </View>
        {form.condition === 'used' && <Field label="مدة الاستخدام بالأشهر" value={form.usageDurationMonths} onChange={(v) => set('usageDurationMonths', v)} numeric />}
        {[
          ['name', 'اسم المنتج العربي'],
          ['nameEn', 'الاسم الأجنبي'],
          ['description', 'وصف المنتج', false, true],
          ['manufacturer', 'الشركة المصنعة'],
          ['countryOfOrigin', 'بلد المنشأ'],
          ['defects', 'العيوب (اكتب لا يوجد عند عدم وجودها)', false, true],
          ['sellerUniversity', 'اسم الجامعة (اختياري)'],
        ].map(([key, label, numeric, multiline]) => (
          <Field key={key} label={label} value={form[key]} onChange={(v) => set(key, v)} numeric={numeric} multiline={multiline} />
        ))}
      </FadeInView>

      <FadeInView delay={70} style={s.card}>
        <View style={s.stepHeader}>
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>2</Text></View>
          <Text style={s.cardTitle}>السعر والكمية والتصنيف</Text>
        </View>
        <Field label="السعر" value={form.price} onChange={(v) => set('price', v)} numeric />
        <Field label="عدد القطع المتوفرة" value={form.stockQuantity} onChange={(v) => set('stockQuantity', v)} numeric />
        <Text style={s.label}>العملة</Text>
        <View style={s.row}>
          {[['SYP', 'ليرة سورية'], ['USD', 'دولار أمريكي']].map(([v, label]) => (
            <Choice key={v} label={label} active={form.currency === v} onPress={() => set('currency', v)} />
          ))}
        </View>
        <Text style={s.label}>التصنيف</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
          {categories.map((c) => <Choice key={c.id} label={c.name} active={form.category === c.name} onPress={() => set('category', c.name)} />)}
        </ScrollView>
      </FadeInView>

      <FadeInView delay={120} style={s.card}>
        <View style={s.stepHeader}>
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>3</Text></View>
          <Text style={s.cardTitle}>موقع الاستلام وبيانات التواصل</Text>
        </View>
        <LocationPickerCard
          title="موقع المنتج (مطلوب لاستلام السائق)"
          subtitle="اضغط تحديد على الخريطة لفتح موقعك الحالي واستخراج المحافظة تلقائياً."
          value={form.pickupLocation}
          onChange={(loc) => setForm((current) => ({ ...current, pickupLocation: loc, sellerProvince: loc.province || current.sellerProvince }))}
        />
        {[['sellerName', 'اسم البائع / المسؤول'], ['sellerPhone', 'رقم الموبايل'], ['sellerWhatsapp', 'رقم الواتساب']].map(([key, label]) => (
          <Field key={key} label={label} value={form[key]} onChange={(v) => set(key, v)} />
        ))}
        {form.condition === 'used' && (
          <View style={{ gap: 6, marginTop: 4 }}>
            <Choice label="أقر بمطابقة الصور والوصف لحالة المنتج" icon="checkmark-circle-outline" active={form.sellerDeclaration} onPress={() => set('sellerDeclaration', !form.sellerDeclaration)} />
            <Choice label="أوافق على شروط ورسوم المنصة" icon="shield-checkmark-outline" active={form.platformFeeAccepted} onPress={() => set('platformFeeAccepted', !form.platformFeeAccepted)} />
          </View>
        )}
      </FadeInView>

      <FadeInView delay={160} style={s.card}>
        <View style={s.stepHeader}>
          <View style={s.stepBadge}><Text style={s.stepBadgeText}>4</Text></View>
          <Text style={s.cardTitle}>صور المنتج ({images.length}/10)</Text>
        </View>
        <Text style={s.muted}>اختر صورتين على الأقل بجودة واضحة.</Text>
        <ScrollView horizontal contentContainerStyle={s.row}>
          {images.map((asset, i) => (
            <View key={`${asset.uri}-${i}`}>
              <Image source={{ uri: asset.uri }} style={s.preview} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`حذف الصورة ${i + 1}`}
                onPress={() => setImages((current) => current.filter((_, index) => index !== i))}
                style={s.remove}
              >
                <Ionicons name="close-circle" size={26} color={colors.danger} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
        <View style={s.row}>
          <Choice label="اختيار من المعرض" icon="images-outline" onPress={() => pick()} />
          <Choice label="التقاط بالكاميرا" icon="camera-outline" onPress={() => pick(true)} />
        </View>
      </FadeInView>

      <ScalePressable testID="submit-listing" disabled={busy} onPress={submit} style={[s.submit, busy && s.disabled]}>
        {busy ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="cloud-upload-outline" size={20} color="#fff" />}
        <Text style={s.submitText}>{busy ? 'جارٍ رفع الصور وإرسال المنتج…' : 'إرسال المنتج للمراجعة'}</Text>
      </ScalePressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 18, paddingBottom: 52 },
  title: { color: colors.ink, fontSize: 24, fontWeight: '900', textAlign: 'right', marginBottom: 6 },
  hint: { color: colors.muted, lineHeight: 22, textAlign: 'right', fontSize: 13, marginBottom: 14 },
  muted: { color: colors.muted, textAlign: 'right', fontSize: 12.5, marginBottom: 8 },
  errorText: { color: colors.danger, textAlign: 'right', fontWeight: '700' },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#edf2f7', ...shadow },
  stepHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9, marginBottom: 12 },
  stepBadge: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  stepBadgeText: { color: colors.primaryDark, fontWeight: '900', fontSize: 13 },
  cardTitle: { color: colors.ink, fontSize: 16.5, fontWeight: '900', textAlign: 'right' },
  field: { marginBottom: 12 },
  label: { color: colors.ink, textAlign: 'right', fontWeight: '800', fontSize: 13, marginVertical: 6 },
  input: { backgroundColor: '#fafcff', color: colors.ink, borderWidth: 1.2, borderColor: colors.border, borderRadius: 14, padding: 13, textAlign: 'right', fontSize: 14.5 },
  multiline: { minHeight: 94, textAlignVertical: 'top' },
  row: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, paddingVertical: 6 },
  choice: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, borderWidth: 1.2, borderColor: colors.border, backgroundColor: '#fafcff', borderRadius: 13, paddingHorizontal: 13, paddingVertical: 11 },
  active: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  choiceText: { color: colors.inkSoft, fontWeight: '700', fontSize: 13 },
  choiceTextActive: { color: colors.primaryDark, fontWeight: '900' },
  preview: { width: 96, height: 96, borderRadius: 14, backgroundColor: colors.bg },
  remove: { position: 'absolute', top: 2, right: 2, backgroundColor: '#fff', borderRadius: 13 },
  submit: { flexDirection: 'row-reverse', gap: 9, backgroundColor: colors.primary, padding: 16, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 8, ...softShadow },
  submitText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  disabled: { opacity: 0.6 },
});
