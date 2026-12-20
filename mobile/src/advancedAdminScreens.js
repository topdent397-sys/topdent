import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api, { errorText } from './api';
import { LocationPickerCard } from './MapboxView';
import { formatNumber } from './domain.cjs';

const C = { primary: '#2563eb', dark: '#1d4ed8', ink: '#172033', muted: '#64748b', bg: '#f1f5f9', card: '#fff', border: '#dbe4ea', danger: '#b91c1c', success: '#1d4ed8' };
function Btn({ title, onPress, secondary = false, danger = false, disabled = false }) { return <Pressable disabled={disabled} onPress={onPress} style={[s.btn, secondary && s.secondary, danger && s.danger, disabled && s.disabled]}><Text style={[s.btnText, secondary && s.secondaryText, danger && s.dangerText]}>{title}</Text></Pressable>; }
function Field({ label, value, onChangeText, placeholder, multiline = false, keyboardType = 'default' }) { return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#94a3b8" multiline={multiline} keyboardType={keyboardType} style={[s.input, multiline && s.multiline]} /></View>; }
function Card({ children }) { return <View style={s.card}>{children}</View>; }
const tabs = [['offers', 'العروض'], ['discounts', 'الخصومات'], ['banners', 'البانرات'], ['delivery', 'التوصيل'], ['collections', 'التحصيلات'], ['rentals', 'الإيجارات']];
const empty = { title: '', description: '', imageUrl: '', linkUrl: '', code: '', discountPercentage: '', discountAmount: '', minOrderAmount: '0', speed: 'normal', sameProvince: '0', otherProvince: '0', status: 'pending_review', managerNote: '', returnCondition: '' };
const label = (v) => ({ new: 'جديد', pending_review: 'قيد المراجعة', approved: 'معتمد', rejected: 'مرفوض', ready: 'جاهز', active: 'فعال', returned: 'مُعاد', closed: 'مغلق', cancelled: 'ملغى', confirmed: 'مؤكد' }[v] || v || '—');
const money = (v, c = 'SYP') => `${formatNumber(v)} ${c === 'USD' ? '$' : 'ل.س'}`;
export function AdvancedAdminScreen({ route }) {
  const [active, setActive] = useState(route?.params?.section || 'offers');
  const [form, setForm] = useState(empty);
  const [shippingForm, setShippingForm] = useState({ pricePerKm: '1500', minCost: '0', defaultDriverLocation: null });
  const [data, setData] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm((x) => ({ ...x, [k]: v }));
  useEffect(() => { if (route?.params?.section) { setActive(route.params.section); setForm(empty); } }, [route?.params?.section]);
  const endpoints = { offers: '/platform/offers', discounts: '/admin/discounts', banners: '/platform/banners', delivery: '/platform/delivery/platform-rates', collections: '/platform/collections', rentals: '/rentals/admin/requests' };
  const endpoint = endpoints[active];
  const load = useCallback(async () => {
    try {
      const r = await api.get(endpoint);
      setData(r);
      if (active === 'delivery') {
        const cfg = await api.get('/platform/shipping-settings').catch(() => null);
        if (cfg?.settings) {
          setShippingForm({
            pricePerKm: String(cfg.settings.pricePerKm ?? 1500),
            minCost: String(cfg.settings.minCost ?? 0),
            defaultDriverLocation: cfg.settings.defaultDriverLocation || null
          });
        }
      }
    } catch (e) { setData({ error: errorText(e) }); }
  }, [endpoint, active]);
  useFocusEffect(React.useCallback(() => { load(); }, [load]));
  const save = async () => { setBusy(true); try { if (active === 'offers') await api.post('/platform/offers', { title: form.title, description: form.description || null, imageUrl: form.imageUrl, merchantId: null, productIds: [], orderIndex: 0, isActive: true }); if (active === 'discounts') await api.post('/admin/discounts', { code: form.code, discountPercentage: form.discountPercentage ? Number(form.discountPercentage) : undefined, discountAmount: form.discountAmount ? Number(form.discountAmount) : undefined, minOrderAmount: Number(form.minOrderAmount || 0), productIds: [] }); if (active === 'banners') await api.post('/platform/banners', { title: form.title || null, imageUrl: form.imageUrl, linkUrl: form.linkUrl || null, orderIndex: 0, isActive: true }); Alert.alert('تم الحفظ', 'تمت إضافة العنصر بنجاح'); setForm(empty); load(); } catch (e) { Alert.alert('تعذر التنفيذ', errorText(e)); } finally { setBusy(false); } };
  const saveShippingPerKm = async () => {
    setBusy(true);
    try {
      await api.put('/platform/shipping-settings', {
        pricePerKm: Number(shippingForm.pricePerKm || 0),
        minCost: Number(shippingForm.minCost || 0),
        ...(shippingForm.defaultDriverLocation ? {
          defaultDriverLat: Number(shippingForm.defaultDriverLocation.lat),
          defaultDriverLng: Number(shippingForm.defaultDriverLocation.lng)
        } : {})
      });
      Alert.alert('تم الحفظ', 'تم تحديث تكلفة الشحن لكل كيلومتر بنجاح');
      load();
    } catch (e) { Alert.alert('تعذر الحفظ', errorText(e)); } finally { setBusy(false); }
  };
  const saveRate = async () => { setBusy(true); try { await api.put(`/platform/delivery/platform-rates/${form.speed}`, { sameProvince: Number(form.sameProvince || 0), otherProvince: Number(form.otherProvince || 0) }); Alert.alert('تم الحفظ', 'تم تحديث تعرفة التوصيل'); setForm(empty); load(); } catch (e) { Alert.alert('تعذر الحفظ', errorText(e)); } finally { setBusy(false); } };
  const updateRental = async (id) => { setBusy(true); try { await api.patch(`/rentals/admin/requests/${id}`, { status: form.status, managerNote: form.managerNote || undefined, returnCondition: form.returnCondition || undefined }); Alert.alert('تم التحديث', 'تم تحديث طلب الإيجار'); load(); } catch (e) { Alert.alert('تعذر التحديث', errorText(e)); } finally { setBusy(false); } };
  const confirmCollection = async (id) => { try { await api.post(`/platform/collections/${id}/confirm`, {}); Alert.alert('تم التأكيد', 'تم تأكيد التحصيل'); load(); } catch (e) { Alert.alert('تعذر التأكيد', errorText(e)); } };
  const list = data.offers || data.items || data.banners || data.discounts || data.rates || data.collections || data.requests || [];
  return <ScrollView style={s.screen} contentContainerStyle={s.content}><Text style={s.brand}>TopDent</Text><Text style={s.title}>الإدارة المتقدمة</Text><Text style={s.subtitle}>العروض والخصومات والتوصيل والتحصيلات والإيجارات</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>{tabs.map(([id, text]) => <Pressable key={id} onPress={() => { setActive(id); setForm(empty); }} style={[s.tab, active === id && s.activeTab]}><Text style={active === id ? s.activeText : s.tabText}>{text}</Text></Pressable>)}</ScrollView>{data.error ? <Text style={s.error}>{data.error}</Text> : <>{['offers', 'discounts', 'banners'].includes(active) && <Card><Text style={s.section}>{active === 'offers' ? 'إضافة عرض' : active === 'discounts' ? 'إضافة رمز خصم' : 'إضافة بانر'}</Text>{active === 'offers' && <><Field label="عنوان العرض" value={form.title} onChangeText={(v) => set('title', v)} /><Field label="الوصف" value={form.description} onChangeText={(v) => set('description', v)} multiline /><Field label="رابط الصورة" value={form.imageUrl} onChangeText={(v) => set('imageUrl', v)} /></>}{active === 'discounts' && <><Field label="رمز الخصم" value={form.code} onChangeText={(v) => set('code', v)} /><Field label="نسبة الخصم" value={form.discountPercentage} onChangeText={(v) => set('discountPercentage', v)} keyboardType="numeric" /><Field label="أو مبلغ الخصم" value={form.discountAmount} onChangeText={(v) => set('discountAmount', v)} keyboardType="numeric" /><Field label="الحد الأدنى للطلب" value={form.minOrderAmount} onChangeText={(v) => set('minOrderAmount', v)} keyboardType="numeric" /></>}{active === 'banners' && <><Field label="عنوان البانر" value={form.title} onChangeText={(v) => set('title', v)} /><Field label="رابط الصورة" value={form.imageUrl} onChangeText={(v) => set('imageUrl', v)} /><Field label="الرابط عند الضغط" value={form.linkUrl} onChangeText={(v) => set('linkUrl', v)} /></>}<Btn title={busy ? 'جارٍ الحفظ...' : 'إضافة'} onPress={save} disabled={busy} /></Card>}{active === 'delivery' && <><Card><Text style={s.section}>تسعير الشحن حسب المسافة (لكل 1 كم)</Text><Field label="تكلفة الشحن لكل 1 كم (ل.س)" value={shippingForm.pricePerKm} onChangeText={(v) => setShippingForm((x) => ({ ...x, pricePerKm: v }))} keyboardType="numeric" /><Field label="الحد الأدنى لتكلفة الشحن (اختياري - ل.س)" value={shippingForm.minCost} onChangeText={(v) => setShippingForm((x) => ({ ...x, minCost: v }))} keyboardType="numeric" /><LocationPickerCard title="نقطة الانطلاق الافتراضية للسائق" subtitle="تُستخدم عند عدم توفر GPS حي لأي سائق متاح." value={shippingForm.defaultDriverLocation} onChange={(loc) => setShippingForm((x) => ({ ...x, defaultDriverLocation: loc }))} /><Btn title={busy ? 'جارٍ الحفظ...' : 'حفظ تسعير الكيلومتر'} onPress={saveShippingPerKm} disabled={busy} /></Card><Card><Text style={s.section}>تعرفة توصيل المنصة الاحتياطية</Text><Field label="السرعة: normal أو urgent أو very_urgent" value={form.speed} onChangeText={(v) => set('speed', v)} /><Field label="ضمن المحافظة" value={form.sameProvince} onChangeText={(v) => set('sameProvince', v)} keyboardType="numeric" /><Field label="محافظة أخرى" value={form.otherProvince} onChangeText={(v) => set('otherProvince', v)} keyboardType="numeric" /><Btn title="حفظ التعرفة" onPress={saveRate} disabled={busy} /></Card></>}{active === 'rentals' && <Card><Text style={s.section}>تحديث طلبات الإيجار</Text><Field label="الحالة" value={form.status} onChangeText={(v) => set('status', v)} placeholder="approved / ready / active / returned / closed" /><Field label="ملاحظة المدير" value={form.managerNote} onChangeText={(v) => set('managerNote', v)} multiline /><Field label="حالة الإرجاع" value={form.returnCondition} onChangeText={(v) => set('returnCondition', v)} multiline /></Card>}{list.map((item, i) => <Card key={item.id || i}><Text style={s.cardTitle}>{item.title || item.code || item.speed || item.order?.order_number || item.rental?.product?.name || `عنصر ${i + 1}`}</Text><Text style={s.muted}>{label(item.status)} {item.amount ? `· ${money(item.amount, item.currency)}` : ''}{item.same_province !== undefined ? ` · داخل: ${money(item.same_province)}` : ''}</Text>{active === 'collections' && !item.confirmed_at && <Btn title="تأكيد التحصيل" onPress={() => confirmCollection(item.id)} />}{active === 'rentals' && <Btn title="تحديث الطلب بهذه الحالة" secondary onPress={() => updateRental(item.id)} disabled={busy} />}</Card>)}</>}</ScrollView>;
}
const s = StyleSheet.create({ screen: { flex: 1, backgroundColor: C.bg }, content: { padding: 18, paddingBottom: 45 }, brand: { color: C.primary, fontSize: 18, fontWeight: '900', textAlign: 'right' }, title: { color: C.ink, fontSize: 28, fontWeight: '900', textAlign: 'right', marginTop: 5 }, subtitle: { color: C.muted, textAlign: 'right', marginTop: 5, marginBottom: 18 }, tabs: { flexDirection: 'row-reverse', gap: 8, paddingBottom: 14 }, tab: { paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#fff', borderRadius: 20, borderWidth: 1, borderColor: C.border }, activeTab: { backgroundColor: '#dbeafe', borderColor: C.primary }, tabText: { color: C.muted, fontWeight: '800' }, activeText: { color: C.primary, fontWeight: '900' }, card: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 12, elevation: 2 }, section: { color: C.ink, fontSize: 20, fontWeight: '900', textAlign: 'right', marginBottom: 14 }, cardTitle: { color: C.ink, fontSize: 16, fontWeight: '900', textAlign: 'right' }, muted: { color: C.muted, textAlign: 'right', lineHeight: 24, marginTop: 6 }, error: { color: C.danger, textAlign: 'right', padding: 20 }, field: { marginBottom: 12 }, label: { color: C.ink, fontWeight: '800', textAlign: 'right', marginBottom: 6 }, input: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: C.border, color: C.ink, paddingHorizontal: 13, paddingVertical: 12, textAlign: 'right' }, multiline: { minHeight: 90, textAlignVertical: 'top' }, btn: { backgroundColor: C.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 12 }, secondary: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.primary }, danger: { borderColor: '#fecaca', borderWidth: 1 }, btnText: { color: '#fff', fontWeight: '900' }, secondaryText: { color: C.primary }, dangerText: { color: C.danger }, disabled: { opacity: 0.5 } });
