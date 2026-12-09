import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors } from './theme';
import { ProvinceSelect } from './ui';
import { LocationPickerCard } from './MapboxView';
import { accessFor, imageUrls, listingPayload, validateListing } from './domain.cjs';

const initial = {
  name: '', nameEn: '', description: '', category: '', condition: 'new', price: '', currency: 'SYP',
  stockQuantity: '1', manufacturer: '', countryOfOrigin: '', defects: '', usageDurationMonths: '',
  sellerUniversity: '', sellerName: '', sellerPhone: '', sellerWhatsapp: '', sellerProvince: '',
  pickupLocation: null,
  deliveryInsideProvince: true, deliveryOutsideProvince: true, sellerDeclaration: false, platformFeeAccepted: false, metadata: {}
};
function Field({ label, value, onChange, numeric = false, multiline = false }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} keyboardType={numeric ? 'decimal-pad' : 'default'} multiline={multiline} style={[s.input, multiline && s.multiline]} /></View>;
}
function Choice({ label, active, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[s.choice, active && s.active]}><Text style={s.text}>{label}</Text></Pressable>;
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
    Promise.all([api.get('/users/me'), api.get('/catalog/categories'), id ? api.get(`/mobile/listings/${id}`) : null])
      .then(([u, c, p]) => {
        if (!alive) return;
        setCategories(c.categories || []);
        const contact = p?.metadata?.seller_contact || {};
        setForm({
          ...initial, category: p?.category || c.categories?.[0]?.name || '',
          sellerName: contact.name || u.full_name || '', sellerPhone: contact.phone || u.phone || '',
          sellerWhatsapp: contact.whatsapp || u.whatsapp || '', sellerProvince: p?.seller_province || u.province || '',
          ...(p ? {
            name: p.name || '', nameEn: p.name_en || '', description: p.description || '', condition: p.condition,
            price: String(p.price), currency: p.currency, stockQuantity: String(p.stock_quantity),
            manufacturer: p.manufacturer || '', countryOfOrigin: p.country_of_origin || '', defects: p.defects || '',
            usageDurationMonths: String(p.usage_duration_months ?? ''), sellerUniversity: p.seller_university || '',
            deliveryInsideProvince: p.delivery_inside_province !== false, deliveryOutsideProvince: p.delivery_outside_province !== false,
            pickupLocation: p.metadata?.pickup_location || null,
            sellerDeclaration: Boolean(p.seller_declaration), platformFeeAccepted: Boolean(p.platform_fee_accepted), metadata: p.metadata || {}
          } : {})
        });
        if (p) setImages(imageUrls(p).map((uri) => ({ uri, remote: true })));
      }).catch((e) => alive && setError(errorText(e))).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [id]);
  const pick = async (camera = false) => {
    if (images.length >= 10) return;
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) return Alert.alert('صلاحية الكاميرا', 'اسمح باستخدام الكاميرا لإضافة صورة.', [
          { text: 'إلغاء', style: 'cancel' }, ...(!permission.canAskAgain ? [{ text: 'الإعدادات', onPress: () => Linking.openSettings().catch(() => {}) }] : [])
        ]);
      }
      // Android system photo picker does not require broad media-library permission.
      const result = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10 - images.length, quality: 0.8 });
      if (!result.canceled) {
        const assets = result.assets || [];
        if (assets.some((a) => a.fileSize > 8 * 1024 * 1024)) return Alert.alert('حجم الصورة كبير', 'الحد الأقصى للصورة 8 ميغابايت.');
        setImages((current) => [...current, ...assets].filter((asset, i, all) => all.findIndex((a) => a.uri === asset.uri) === i).slice(0, 10));
      }
    } catch (e) { Alert.alert('تعذر إضافة الصورة', errorText(e)); }
  };
  const submit = async () => {
    if (sending.current) return;
    const validation = validateListing(form, images.length);
    if (validation) return Alert.alert('راجع البيانات', validation);
    if (!form.pickupLocation || !Number.isFinite(Number(form.pickupLocation.lat)) || !Number.isFinite(Number(form.pickupLocation.lng))) {
      return Alert.alert('موقع المنتج مطلوب', 'يرجى تحديد موقع المنتج عبر مشاركة الموقع الحالي أو تحديده على الخريطة.');
    }
    sending.current = true; setBusy(true);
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
      Alert.alert('تم الإرسال للمراجعة', result.message || 'سيظهر المنتج بعد موافقة الإدارة.', [{ text: 'حسناً', onPress: () => navigation.goBack() }]);
    } catch (e) { Alert.alert('تعذر إرسال المنتج', errorText(e)); } finally { sending.current = false; setBusy(false); }
  };
  if (loading || error) return <View style={s.content}><Text style={s.text}>{error || 'جارٍ تحميل نموذج المنتج…'}</Text></View>;
  return <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <Text style={s.title}>{id ? 'تعديل المنتج' : 'عرض منتج للبيع'}</Text>
    <Text style={s.hint}>تراجع TopDent المنتجات والتعديلات قبل نشرها. بيانات التواصل خاصة بفريق إدارة الطلبات.</Text>
    <View style={s.row}>{[['new', 'جديد'], ['used', 'مستعمل']].map(([v, label]) => <Choice key={v} label={label} active={form.condition === v} onPress={() => set('condition', v)} />)}</View>
    {form.condition === 'used' && <Field label="مدة الاستخدام بالأشهر" value={form.usageDurationMonths} onChange={(v) => set('usageDurationMonths', v)} numeric />}
    {[
      ['name', 'اسم المنتج العربي'], ['nameEn', 'الاسم الأجنبي'], ['description', 'وصف المنتج', false, true],
      ['price', 'السعر', true], ['stockQuantity', 'عدد القطع', true], ['manufacturer', 'الشركة المصنعة'],
      ['countryOfOrigin', 'بلد المنشأ'], ['defects', 'العيوب (اكتب لا يوجد عند عدم وجودها)', false, true],
      ['sellerUniversity', 'اسم الجامعة (اختياري)']
    ].map(([key, label, numeric, multiline]) => <Field key={key} label={label} value={form[key]} onChange={(v) => set(key, v)} numeric={numeric} multiline={multiline} />)}
    <Text style={s.label}>العملة</Text>
    <View style={s.row}>{[['SYP', 'ليرة سورية'], ['USD', 'دولار أمريكي']].map(([v, label]) => <Choice key={v} label={label} active={form.currency === v} onPress={() => set('currency', v)} />)}</View>
    <Text style={s.label}>التصنيف</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>{categories.map((c) => <Choice key={c.id} label={c.name} active={form.category === c.name} onPress={() => set('category', c.name)} />)}</ScrollView>
    <ProvinceSelect value={form.sellerProvince} onChange={(v) => set('sellerProvince', v)} />
    <LocationPickerCard
      title="موقع المنتج (مطلوب لاستلام السائق)"
      subtitle="شارك موقعك الحالي بدقة أو حدد موقع المنتج على خريطة Mapbox ليتمكن سائق TopDent من استلامه وحساب تكلفة الشحن بدقة."
      value={form.pickupLocation}
      onChange={(loc) => set('pickupLocation', loc)}
    />
    {[['sellerName', 'اسم المستخدم'], ['sellerPhone', 'رقم الموبايل'], ['sellerWhatsapp', 'رقم الواتساب']].map(([key, label]) => <Field key={key} label={label} value={form[key]} onChange={(v) => set(key, v)} />)}
    <Text style={s.label}>إمكانية توفير التوصيل لفريق TopDent</Text>
    {[['deliveryInsideProvince', 'داخل المحافظة'], ['deliveryOutsideProvince', 'خارج المحافظة']].map(([key, label]) => <Choice key={key} label={`${form[key] ? '✓' : '—'} ${label}`} active={form[key]} onPress={() => set(key, !form[key])} />)}
    {form.condition === 'used' && <>
      <Choice label="أقر بمطابقة الصور والوصف لحالة المنتج" active={form.sellerDeclaration} onPress={() => set('sellerDeclaration', !form.sellerDeclaration)} />
      <Choice label="أوافق على شروط ورسوم المنصة" active={form.platformFeeAccepted} onPress={() => set('platformFeeAccepted', !form.platformFeeAccepted)} />
    </>}
    <Text style={s.label}>صور المنتج ({images.length}/10) — صورتان على الأقل</Text>
    <ScrollView horizontal contentContainerStyle={s.row}>{images.map((asset, i) => <View key={`${asset.uri}-${i}`}><Image source={{ uri: asset.uri }} style={s.preview} /><Pressable accessibilityRole="button" accessibilityLabel={`حذف الصورة ${i + 1}`} onPress={() => setImages((current) => current.filter((_, index) => index !== i))} style={s.remove}><Ionicons name="close-circle" size={26} color={colors.danger} /></Pressable></View>)}</ScrollView>
    <View style={s.row}><Choice label="اختيار الصور" onPress={() => pick()} /><Choice label="الكاميرا" onPress={() => pick(true)} /></View>
    <Pressable testID="submit-listing" disabled={busy} onPress={submit} style={[s.submit, busy && s.disabled]}><Text style={s.submitText}>{busy ? 'جارٍ رفع الصور وإرسال المنتج…' : 'إرسال للمراجعة'}</Text></Pressable>
  </ScrollView>;
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg }, content: { padding: 18, paddingBottom: 48 }, title: { color: colors.ink, fontSize: 25, fontWeight: '900', textAlign: 'right', marginBottom: 12 },
  hint: { color: colors.muted, lineHeight: 23, textAlign: 'right', marginBottom: 18 }, text: { color: colors.ink, textAlign: 'right' },
  field: { marginBottom: 14 }, label: { color: colors.ink, textAlign: 'right', fontWeight: '700', marginVertical: 8 },
  input: { backgroundColor: colors.card, color: colors.ink, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 13, textAlign: 'right', fontSize: 15 },
  multiline: { minHeight: 100, textAlignVertical: 'top' }, row: { flexDirection: 'row-reverse', gap: 10, paddingVertical: 8 },
  choice: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 12, padding: 13, marginBottom: 8 },
  active: { borderColor: colors.primary, backgroundColor: colors.border }, preview: { width: 100, height: 100, borderRadius: 12 }, remove: { position: 'absolute', top: 2, right: 2 },
  submit: { backgroundColor: colors.primary, padding: 16, borderRadius: 14, alignItems: 'center', marginTop: 18 }, submitText: { color: colors.card, fontWeight: '800' }, disabled: { opacity: 0.6 }
});
