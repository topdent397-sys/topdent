import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors as C, shadow, softShadow, statusPalette } from './theme';
import { FadeInView, PulseDot, ScalePressable } from './motion';
import { formatCoords, MapboxRouteMap } from './MapboxView';
import { formatNumber } from './domain.cjs';

const STATUS_OPTIONS = [
  ['pending_review', 'قيد المراجعة'],
  ['approved', 'معتمد'],
  ['preparing', 'قيد التجهيز'],
  ['ready_for_delivery', 'جاهز للتوصيل'],
  ['rejected', 'مرفوض'],
];

const STATUS_LABELS = {
  new: 'جديد',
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
};

function Btn({ title, icon, onPress, secondary = false, danger = false, disabled = false }) {
  return (
    <ScalePressable disabled={disabled} onPress={onPress} style={[s.btn, secondary && s.secondary, danger && s.danger, disabled && s.disabled]}>
      {icon ? <Ionicons name={icon} size={17} color={danger ? C.danger : secondary ? C.primaryDark : '#fff'} /> : null}
      <Text style={[s.btnText, secondary && s.secondaryText, danger && s.dangerText]}>{title}</Text>
    </ScalePressable>
  );
}

function Field({ label, value, onChangeText, placeholder, multiline = false, keyboardType = 'default' }) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#94a3b8"
        multiline={multiline}
        keyboardType={keyboardType}
        style={[s.input, multiline && s.multiline]}
      />
    </View>
  );
}

function Card({ children, delay = 0 }) {
  return <FadeInView delay={delay} style={s.card}>{children}</FadeInView>;
}

const money = (v, c = 'SYP') => `${formatNumber(v)} ${c === 'USD' ? '$' : 'ل.س'}`;

export function OrderDetailScreen({ route }) {
  const [data, setData] = useState(null);
  const [liveDriver, setLiveDriver] = useState(null);
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const id = route.params?.id;

  const load = useCallback(async () => {
    try {
      const r = await api.get(`/platform/orders/${id}`);
      setData(r);
      setStatus(r.order?.status || '');
      if (r.order?.driver_location) setLiveDriver(r.order.driver_location);
    } catch (e) {
      Alert.alert('تعذر التحميل', errorText(e));
    }
  }, [id]);

  const refreshTracking = useCallback(async () => {
    try {
      const tr = await api.get(`/mobile/orders/${id}/tracking`);
      if (tr.driverLocation) setLiveDriver(tr.driverLocation);
      else Alert.alert('التتبع', 'لم يشارك السائق موقعه الحي بعد.');
    } catch (e) {
      Alert.alert('تعذر تحديث التتبع', errorText(e));
    }
  }, [id]);

  useEffect(() => {
    if (!data?.order?.assigned_driver_id) return undefined;
    const timer = setInterval(() => { refreshTracking(); }, 5000);
    return () => clearInterval(timer);
  }, [data?.order?.assigned_driver_id, refreshTracking]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const update = async () => {
    setBusy(true);
    try {
      await api.patch(`/platform/orders/${id}/status`, { status, reason: reason || undefined });
      Alert.alert('تم التحديث', 'تم تحديث حالة الطلب بنجاح');
      setReason('');
      load();
    } catch (e) {
      Alert.alert('تعذر التحديث', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return (
      <View style={s.screen}>
        <Text style={[s.muted, { textAlign: 'center', marginTop: 40 }]}>جارٍ تحميل تفاصيل الطلب…</Text>
      </View>
    );
  }

  const order = data.order || {};
  const routeInfo = order.route || order.price_snapshot?.route || order.delivery_rate_snapshot?.route || null;
  const relatedOrders = order.related_orders || [];
  const palette = statusPalette(order.status);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <FadeInView style={s.headerCard}>
        <View style={s.headerTop}>
          <Text style={s.headerOrder}>{order.order_number}</Text>
          <View style={[s.statusPill, { backgroundColor: palette.bg, borderColor: palette.border }]}>
            <Text style={[s.statusText, { color: palette.text }]}>{STATUS_LABELS[order.status] || order.status}</Text>
          </View>
        </View>
        <Text style={s.headerSub}>{order.customer_name || order.customer?.full_name || '—'} · {order.customer_phone || order.customer?.phone || '—'}</Text>
      </FadeInView>

      <Card delay={50}>
        <Text style={s.cardTitle}>بيانات العميل والفاتورة</Text>
        <Text style={s.body}>{order.province || order.customer?.province || ''} · {order.area || ''} · {order.address || order.customer?.address || ''}</Text>
        <View style={s.line}>
          <Text style={s.detailKey}>الشحن</Text>
          <Text style={s.detailValue}>{money(order.delivery_cost, order.currency)}</Text>
        </View>
        <Text style={s.big}>الإجمالي: {money(order.total, order.currency)}</Text>
      </Card>

      {routeInfo && (
        <Card delay={90}>
          <View style={s.headerTop}>
            <Text style={s.cardTitle}>خريطة مسار التوصيل والتتبع</Text>
            <PulseDot active={Boolean(liveDriver || order.driver_location)} color="#10b981" size={9} />
          </View>
          <Text style={s.body}>
            المسافة: {routeInfo.totalDistanceKm} كم · الوقت التقديري: {routeInfo.estimatedDurationMin} دقيقة · التعرفة: {money(routeInfo.pricePerKm)} / كم
          </Text>
          {(routeInfo.pickupStops || []).map((stop) => (
            <View key={`${stop.merchantId}-${stop.stopNumber}`} style={s.line}>
              <Text style={s.detailValue}>#{stop.stopNumber} {stop.companyName}</Text>
              <Text style={s.detailKey}>{stop.address || formatCoords(stop)}</Text>
            </View>
          ))}
          <View style={{ marginTop: 10 }}>
            <MapboxRouteMap route={routeInfo} liveDriverLocation={liveDriver || order.driver_location || routeInfo.driverOrigin} height={240} />
          </View>
          {order.assigned_driver_id ? <Btn title="تحديث موقع السائق" icon="locate-outline" secondary onPress={refreshTracking} /> : null}
        </Card>
      )}

      <Card delay={130}>
        <Text style={s.cardTitle}>المنتجات المطلوبة</Text>
        {(order.items || []).map((item, i) => (
          <View key={item.id || i} style={s.line}>
            <Text style={s.detailValue}>{item.product_name || item.product?.name || item.name || 'منتج'}</Text>
            <Text style={s.detailKey}>{item.quantity || 1} × {money(item.price, order.currency)}</Text>
          </View>
        ))}
        {relatedOrders.length > 1 && (
          <>
            <Text style={s.muted}>الشركات ضمن نفس الطلب المجمع ({relatedOrders.length}):</Text>
            {relatedOrders.map((sub) => (
              <View key={sub.id} style={s.line}>
                <Text style={s.detailValue}>{sub.merchant?.company_name || sub.order_number}</Text>
                <Text style={s.detailKey}>{(sub.items || []).length} منتج · {money(sub.total)}</Text>
              </View>
            ))}
          </>
        )}
      </Card>

      <Card delay={170}>
        <Text style={s.cardTitle}>تحديث حالة الطلب</Text>
        <View style={s.chipsRow}>
          {STATUS_OPTIONS.map(([val, label]) => {
            const active = status === val;
            return (
              <ScalePressable key={val} onPress={() => setStatus(val)} style={[s.chip, active && s.chipActive]}>
                <Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text>
              </ScalePressable>
            );
          })}
        </View>
        <Field label="سبب أو ملاحظة (اختياري)" value={reason} onChangeText={setReason} multiline placeholder="اكتب ملاحظة للتحديث…" />
        <Btn title={busy ? 'جارٍ الحفظ…' : 'حفظ الحالة الجديدة'} icon="checkmark-circle-outline" onPress={update} disabled={busy} />
      </Card>

      <Text style={s.section}>سجل الحالات</Text>
      {(data.history || []).map((entry, i) => (
        <Card key={entry.id || i}>
          <Text style={s.cardTitle}>{STATUS_LABELS[entry.to_status || entry.status] || entry.to_status || entry.status}</Text>
          <Text style={s.muted}>{entry.actor?.full_name || 'النظام'} · {entry.created_at}</Text>
          {entry.reason ? <Text style={s.body}>{entry.reason}</Text> : null}
        </Card>
      ))}
    </ScrollView>
  );
}

export function AssignDriverScreen({ route, navigation }) {
  const [drivers, setDrivers] = useState([]);
  const [driverId, setDriverId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/platform/drivers')
      .then((r) => setDrivers((r.drivers || []).filter((d) => d.is_active && d.is_available)))
      .catch((e) => Alert.alert('تعذر التحميل', errorText(e)));
  }, []);

  const assign = async () => {
    if (!driverId) return;
    setBusy(true);
    try {
      await api.post(`/platform/orders/${route.params.orderId}/assign-driver`, { driverId, note: note || undefined });
      Alert.alert('تم التعيين', 'تم تعيين السائق وإرسال المسار إلى خريطته بنجاح', [{ text: 'حسناً', onPress: () => navigation.goBack() }]);
    } catch (e) {
      Alert.alert('تعذر التعيين', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.title}>تعيين سائق</Text>
      <Text style={s.subtitle}>اختر سائقاً متاحاً ليصله الطلب مع المسار الكامل</Text>
      {drivers.map((driver) => {
        const gps = driver.vehicle_info?.current_location;
        return (
          <Pressable key={driver.id} onPress={() => setDriverId(driver.id)} style={[s.card, driverId === driver.id && s.selected]}>
            <Text style={s.cardTitle}>{driver.user?.full_name || driver.id}</Text>
            <Text style={s.muted}>{driver.driver_type === 'platform' ? 'سائق المنصة' : 'سائق شركة'} · {driver.plate_number || 'بدون لوحة'}</Text>
            <Text style={s.muted}>{gps ? `موقع GPS حي: ${formatCoords(gps)}` : 'لم يُفعّل GPS المباشر بعد'}</Text>
          </Pressable>
        );
      })}
      <Field label="ملاحظة للسائق" value={note} onChangeText={setNote} multiline />
      <Btn title="تأكيد التعيين وإرسال المسار" onPress={assign} disabled={busy || !driverId} />
    </ScrollView>
  );
}

export function ProductEditScreen({ route, navigation }) {
  const [product, setProduct] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', price: '', stockQuantity: '', status: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/platform/products/${route.params.id}`)
      .then((r) => {
        const p = r.product || r;
        setProduct(p);
        setForm({ name: p.name || '', description: p.description || '', price: String(p.price || ''), stockQuantity: String(p.stock_quantity ?? ''), status: p.status || '' });
      })
      .catch((e) => Alert.alert('تعذر التحميل', errorText(e)));
  }, [route.params.id]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const save = async () => {
    setBusy(true);
    try {
      await api.patch(`/platform/products/${route.params.id}`, { name: form.name, description: form.description, price: Number(form.price), stockQuantity: Number(form.stockQuantity), status: form.status || undefined });
      Alert.alert('تم الحفظ', 'تم تحديث المنتج');
      navigation.goBack();
    } catch (e) {
      Alert.alert('تعذر الحفظ', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!product) return <View style={s.screen}><Text style={s.muted}>جارٍ تحميل المنتج…</Text></View>;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.title}>تعديل المنتج</Text>
      <Text style={s.subtitle}>{product.name}</Text>
      <Card>
        <Field label="اسم المنتج" value={form.name} onChangeText={(v) => set('name', v)} />
        <Field label="الوصف" value={form.description} onChangeText={(v) => set('description', v)} multiline />
        <Field label="السعر" value={form.price} onChangeText={(v) => set('price', v)} keyboardType="numeric" />
        <Field label="المخزون" value={form.stockQuantity} onChangeText={(v) => set('stockQuantity', v)} keyboardType="numeric" />
        <Btn title={busy ? 'جارٍ الحفظ…' : 'حفظ التعديلات'} onPress={save} disabled={busy} />
      </Card>
    </ScrollView>
  );
}

export function RoleAssignmentScreen() { return null; }
export function RecordDetailScreen() { return null; }

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 18, paddingBottom: 46 },
  headerCard: { backgroundColor: C.primaryDark, borderRadius: 22, padding: 18, marginBottom: 14, ...softShadow },
  headerTop: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headerOrder: { color: '#fff', fontSize: 20, fontWeight: '900' },
  headerSub: { color: '#dbeafe', fontSize: 13, textAlign: 'right', marginTop: 6 },
  statusPill: { borderWidth: 1, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 11, fontWeight: '900' },
  title: { color: C.ink, fontSize: 24, fontWeight: '900', textAlign: 'right', marginTop: 5 },
  subtitle: { color: C.muted, textAlign: 'right', marginTop: 5, marginBottom: 16 },
  section: { color: C.ink, fontSize: 18, fontWeight: '900', textAlign: 'right', marginVertical: 12 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#edf2f7', ...shadow },
  selected: { borderWidth: 2, borderColor: C.primary, backgroundColor: '#eff6ff' },
  cardTitle: { color: C.ink, fontSize: 16, fontWeight: '900', textAlign: 'right', marginBottom: 6 },
  detailKey: { color: C.muted, fontSize: 12.5, textAlign: 'right' },
  detailValue: { color: C.ink, fontWeight: '800', fontSize: 13.5, textAlign: 'right' },
  body: { color: C.inkSoft, lineHeight: 23, textAlign: 'right', marginTop: 4, fontSize: 13.5 },
  muted: { color: C.muted, fontSize: 12.5, textAlign: 'right', marginTop: 4 },
  big: { color: C.primaryDark, fontSize: 21, fontWeight: '900', textAlign: 'right', marginTop: 10 },
  line: { flexDirection: 'row-reverse', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', gap: 8 },
  chipsRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: '#fafcff', borderRadius: 99, paddingHorizontal: 13, paddingVertical: 8 },
  chipActive: { backgroundColor: C.primarySoft, borderColor: C.primary },
  chipText: { color: C.inkSoft, fontSize: 12.5, fontWeight: '700' },
  chipTextActive: { color: C.primaryDark, fontWeight: '900' },
  field: { marginBottom: 12 },
  label: { color: C.ink, fontWeight: '800', fontSize: 13, textAlign: 'right', marginBottom: 6 },
  input: { backgroundColor: '#fafcff', borderWidth: 1.2, borderColor: C.border, borderRadius: 14, color: C.ink, paddingHorizontal: 13, paddingVertical: 12, textAlign: 'right' },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
  btn: { flexDirection: 'row-reverse', gap: 8, backgroundColor: C.primary, borderRadius: 14, padding: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10, ...softShadow },
  secondary: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, shadowOpacity: 0, elevation: 0 },
  danger: { backgroundColor: C.dangerSoft, borderColor: '#fecaca', borderWidth: 1, shadowOpacity: 0, elevation: 0 },
  btnText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  secondaryText: { color: C.primaryDark },
  dangerText: { color: C.danger },
  disabled: { opacity: 0.5 },
});
