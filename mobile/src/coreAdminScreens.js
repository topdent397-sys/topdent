import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api, { errorText } from './api';
import { formatCoords, MapboxRouteMap } from './MapboxView';

const C = { primary: '#2563eb', dark: '#1d4ed8', ink: '#172033', muted: '#64748b', bg: '#f1f5f9', card: '#fff', border: '#dbe4ea', danger: '#b91c1c' };
function Btn({ title, onPress, secondary = false, danger = false, disabled = false }) { return <Pressable disabled={disabled} onPress={onPress} style={[s.btn, secondary && s.secondary, danger && s.danger, disabled && s.disabled]}><Text style={[s.btnText, secondary && s.secondaryText, danger && s.dangerText]}>{title}</Text></Pressable>; }
function Field({ label, value, onChangeText, placeholder, multiline = false, keyboardType = 'default' }) { return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#94a3b8" multiline={multiline} keyboardType={keyboardType} style={[s.input, multiline && s.multiline]} /></View>; }
function Card({ children }) { return <View style={s.card}>{children}</View>; }
const money = (v, c = 'SYP') => `${Number(v || 0).toLocaleString('ar-SY')} ${c === 'USD' ? '$' : 'ل.س'}`;
export function OrderDetailScreen({ route, navigation }) {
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
  useFocusEffect(React.useCallback(() => { load(); }, [load]));
  const update = async () => {
    setBusy(true);
    try {
      await api.patch(`/platform/orders/${id}/status`, { status, reason: reason || undefined });
      Alert.alert('تم التحديث', 'تم تحديث حالة الطلب');
      load();
    } catch (e) {
      Alert.alert('تعذر التحديث', errorText(e));
    } finally {
      setBusy(false);
    }
  };
  if (!data) return <View style={s.screen}><Text style={s.muted}>جارٍ تحميل تفاصيل الطلب...</Text></View>;
  const order = data.order || {};
  const routeInfo = order.route || order.price_snapshot?.route || order.delivery_rate_snapshot?.route || null;
  const relatedOrders = order.related_orders || [];
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.brand}>TopDent</Text>
      <Text style={s.title}>تفاصيل الطلب والمسار</Text>
      <Text style={s.subtitle}>{order.order_number}</Text>
      <Card>
        <Text style={s.cardTitle}>بيانات العميل والفاتورة</Text>
        <Text style={s.body}>{order.customer_name || order.customer?.full_name || '—'} · {order.customer_phone || order.customer?.phone || '—'}</Text>
        <Text style={s.body}>{order.province || order.customer?.province || ''} · {order.address || order.customer?.address || ''}</Text>
        <Text style={s.muted}>الشحن: {money(order.delivery_cost, order.currency)}</Text>
        <Text style={s.big}>الإجمالي: {money(order.total, order.currency)}</Text>
      </Card>
      {routeInfo && (
        <Card>
          <Text style={s.cardTitle}>خريطة مسار التوصيل ونقطة التتبع</Text>
          <Text style={s.body}>
            المسافة الإجمالية: {routeInfo.totalDistanceKm} كم · الوقت التقديري: {routeInfo.estimatedDurationMin} دقيقة · التعرفة: {money(routeInfo.pricePerKm)} / كم
          </Text>
          <Text style={s.muted}>
            إجمالي شحن المسار: {money(routeInfo.totalShippingCost)} · نقاط الاستلام: {routeInfo.pickupStops?.length || 0}
          </Text>
          {(routeInfo.pickupStops || []).map((stop) => (
            <View key={`${stop.merchantId}-${stop.stopNumber}`} style={s.line}>
              <Text style={s.detailValue}>#{stop.stopNumber} {stop.companyName}</Text>
              <Text style={s.detailKey}>{stop.address || formatCoords(stop)}</Text>
            </View>
          ))}
          <MapboxRouteMap route={routeInfo} liveDriverLocation={liveDriver || order.driver_location || routeInfo.driverOrigin} height={240} />
          {order.assigned_driver_id ? <Btn title="تحديث نقطة تتبع السائق" secondary onPress={refreshTracking} /> : null}
        </Card>
      )}
      <Card>
        <Text style={s.cardTitle}>العناصر</Text>
        {(order.items || []).map((item, i) => (
          <View key={item.id || i} style={s.line}>
            <Text style={s.detailValue}>{item.product_name || item.product?.name || item.name || 'منتج'}</Text>
            <Text style={s.detailKey}>{item.quantity || 1} × {money(item.price, order.currency)}</Text>
          </View>
        ))}
        {relatedOrders.length > 1 && (
          <>
            <Text style={s.muted}>كل الشركات ضمن نفس الطلب المجمع ({relatedOrders.length}):</Text>
            {relatedOrders.map((sub) => (
              <View key={sub.id} style={s.line}>
                <Text style={s.detailValue}>{sub.merchant?.company_name || sub.order_number}</Text>
                <Text style={s.detailKey}>{(sub.items || []).length} منتج · {money(sub.total)}</Text>
              </View>
            ))}
          </>
        )}
      </Card>
      <Card>
        <Text style={s.cardTitle}>تحديث الحالة</Text>
        <Field label="الحالة الجديدة" value={status} onChangeText={setStatus} placeholder="approved / preparing / ready_for_delivery" />
        <Field label="سبب أو ملاحظة" value={reason} onChangeText={setReason} multiline />
        <Btn title="حفظ الحالة" onPress={update} disabled={busy} />
      </Card>
      <Text style={s.section}>سجل الحالات</Text>
      {(data.history || []).map((entry, i) => (
        <Card key={entry.id || i}>
          <Text style={s.cardTitle}>{entry.to_status || entry.status}</Text>
          <Text style={s.muted}>{entry.actor?.full_name || 'النظام'} · {entry.created_at}</Text>
          <Text style={s.body}>{entry.reason || '—'}</Text>
        </Card>
      ))}
      <Btn title="تعيين سائق للمسار" onPress={() => navigation.navigate('AssignDriver', { orderId: id })} />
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
      <Text style={s.brand}>TopDent</Text>
      <Text style={s.title}>تعيين سائق</Text>
      <Text style={s.subtitle}>اختر سائقاً متاحاً ليصله الطلب مع المسار الكامل ونقطة التتبع</Text>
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
export function ProductEditScreen({ route, navigation }) { const [product, setProduct] = useState(null); const [form, setForm] = useState({ name: '', description: '', price: '', stockQuantity: '', status: '' }); const [busy, setBusy] = useState(false); useEffect(() => { api.get(`/platform/products/${route.params.id}`).then((r) => { const p = r.product || r; setProduct(p); setForm({ name: p.name || '', description: p.description || '', price: String(p.price || ''), stockQuantity: String(p.stock_quantity ?? ''), status: p.status || '' }); }).catch((e) => Alert.alert('تعذر التحميل', errorText(e))); }, [route.params.id]); const set = (k, v) => setForm((f) => ({ ...f, [k]: v })); const save = async () => { setBusy(true); try { await api.patch(`/platform/products/${route.params.id}`, { name: form.name, description: form.description, price: Number(form.price), stockQuantity: Number(form.stockQuantity), status: form.status || undefined }); Alert.alert('تم الحفظ', 'تم تحديث المنتج'); navigation.goBack(); } catch (e) { Alert.alert('تعذر الحفظ', errorText(e)); } finally { setBusy(false); } }; if (!product) return <View style={s.screen}><Text style={s.muted}>جارٍ تحميل المنتج...</Text></View>; return <ScrollView style={s.screen} contentContainerStyle={s.content}><Text style={s.brand}>TopDent</Text><Text style={s.title}>تعديل المنتج</Text><Text style={s.subtitle}>{product.name}</Text><Card><Field label="اسم المنتج" value={form.name} onChangeText={(v) => set('name', v)} /><Field label="الوصف" value={form.description} onChangeText={(v) => set('description', v)} multiline /><Field label="السعر" value={form.price} onChangeText={(v) => set('price', v)} keyboardType="numeric" /><Field label="المخزون" value={form.stockQuantity} onChangeText={(v) => set('stockQuantity', v)} keyboardType="numeric" /><Field label="الحالة" value={form.status} onChangeText={(v) => set('status', v)} placeholder="pending / approved / inactive" /><Btn title={busy ? 'جارٍ الحفظ...' : 'حفظ التعديلات'} onPress={save} disabled={busy} /></Card></ScrollView>; }
export function RoleAssignmentScreen() { const [roles, setRoles] = useState([]); const [users, setUsers] = useState([]); const [userId, setUserId] = useState(''); const [roleId, setRoleId] = useState(''); const [companyId, setCompanyId] = useState(''); const [scopeType, setScopeType] = useState('global'); const [busy, setBusy] = useState(false); const load = () => Promise.all([api.get('/platform/roles'), api.get('/platform/users')]).then(([r, u]) => { setRoles(r.roles || []); setUsers(u.users || []); }).catch((e) => Alert.alert('تعذر التحميل', errorText(e))); useFocusEffect(React.useCallback(() => { load(); }, [])); const assign = async () => { setBusy(true); try { await api.post('/platform/roles/assign', { userId, roleId, companyId: companyId || null, scopeType }); Alert.alert('تم التعيين', 'تم تعيين الدور والنطاق'); load(); } catch (e) { Alert.alert('تعذر التعيين', errorText(e)); } finally { setBusy(false); } }; return <ScrollView style={s.screen} contentContainerStyle={s.content}><Text style={s.brand}>TopDent</Text><Text style={s.title}>تعيين الأدوار</Text><Text style={s.subtitle}>تعيين صلاحية لمستخدم ضمن نطاق المنصة أو الشركة</Text><Card><Field label="معرّف المستخدم أو اختر من القائمة" value={userId} onChangeText={setUserId} placeholder="UUID" />{users.slice(0, 20).map((u) => <Pressable key={u.id} onPress={() => setUserId(u.id)} style={[s.option, userId === u.id && s.selected]}><Text>{u.full_name} · {u.email}</Text></Pressable>)}<Field label="معرّف الدور" value={roleId} onChangeText={setRoleId} placeholder="UUID" />{roles.map((r) => <Pressable key={r.id} onPress={() => setRoleId(r.id)} style={[s.option, roleId === r.id && s.selected]}><Text>{r.name_ar} · {r.key}</Text></Pressable>)}<Field label="معرّف الشركة اختياري" value={companyId} onChangeText={setCompanyId} placeholder="UUID" /><Field label="النطاق: global أو company" value={scopeType} onChangeText={setScopeType} /><Btn title="تعيين الدور" onPress={assign} disabled={busy || !userId || !roleId} /></Card></ScrollView>; }
export function RecordDetailScreen({ route }) { const [data, setData] = useState(null); const endpoint = route.params?.endpoint; useEffect(() => { api.get(endpoint).then(setData).catch((e) => Alert.alert('تعذر التحميل', errorText(e))); }, [endpoint]); const fieldLabels = { id: 'المعرّف', order_number: 'رقم الطلب', invoice_number: 'رقم الفاتورة', company_name: 'اسم الشركة', full_name: 'الاسم', email: 'البريد الإلكتروني', phone: 'الهاتف', status: 'الحالة', approval_status: 'حالة الاعتماد', is_active: 'فعال', is_available: 'متاح', driver_type: 'نوع السائق', plate_number: 'رقم اللوحة', province: 'المحافظة', area: 'المنطقة', address: 'العنوان', total: 'الإجمالي', subtotal: 'المجموع الفرعي', discount_amount: 'الخصم', delivery_cost: 'التوصيل', price: 'السعر', stock_quantity: 'المخزون', currency: 'العملة', created_at: 'تاريخ الإنشاء', updated_at: 'آخر تعديل', issued_at: 'تاريخ الإصدار', description: 'الوصف', category: 'التصنيف', condition: 'الحالة', notes: 'ملاحظات' }; const renderObject = (title, value) => { const entries = Object.entries(value || {}).filter(([, item]) => item === null || typeof item !== 'object'); if (!entries.length) return null; return <Card key={title}><Text style={s.cardTitle}>{title}</Text>{entries.map(([key, item]) => <View key={key} style={s.detailRow}><Text style={s.detailKey}>{fieldLabels[key] || key}</Text><Text style={s.detailValue}>{item === null || item === '' ? '—' : typeof item === 'boolean' ? (item ? 'نعم' : 'لا') : String(item)}</Text></View>)}</Card>; }; if (!data) return <View style={s.screen}><Text style={s.muted}>جارٍ تحميل التفاصيل...</Text></View>; const root = data.data || data; return <ScrollView style={s.screen} contentContainerStyle={s.content}><Text style={s.brand}>TopDent</Text><Text style={s.title}>{route.params?.title || 'التفاصيل الكاملة'}</Text><Text style={s.subtitle}>بيانات كاملة بنفس محتوى لوحة الموقع</Text>{renderObject('البيانات الأساسية', root)}{Object.entries(root).filter(([, value]) => value && typeof value === 'object' && !Array.isArray(value)).map(([key, value]) => renderObject(key, value))}{Object.entries(root).filter(([, value]) => Array.isArray(value)).map(([key, rows]) => <Card key={key}><Text style={s.cardTitle}>{key} ({rows.length})</Text>{rows.map((row, index) => <Text key={row.id || index} style={s.json}>{JSON.stringify(row, null, 2)}</Text>)}</Card>)}</ScrollView>; }
const s = StyleSheet.create({ screen: { flex: 1, backgroundColor: C.bg }, content: { padding: 18, paddingBottom: 45 }, brand: { color: C.primary, fontSize: 18, fontWeight: '900', textAlign: 'right' }, title: { color: C.ink, fontSize: 28, fontWeight: '900', textAlign: 'right', marginTop: 5 }, subtitle: { color: C.muted, textAlign: 'right', marginTop: 5, marginBottom: 18 }, section: { color: C.ink, fontSize: 20, fontWeight: '900', textAlign: 'right', marginVertical: 12 }, card: { backgroundColor: C.card, borderRadius: 18, padding: 16, marginBottom: 12, elevation: 2 }, selected: { borderWidth: 2, borderColor: C.primary, backgroundColor: '#eff6ff' }, cardTitle: { color: C.ink, fontSize: 16, fontWeight: '900', textAlign: 'right' }, detailRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#eef2f7' }, detailKey: { color: C.muted, fontSize: 12, flex: 1, textAlign: 'right' }, detailValue: { color: C.ink, fontWeight: '800', flex: 2, textAlign: 'right' }, json: { color: '#475569', fontSize: 11, lineHeight: 19, textAlign: 'left', paddingVertical: 8 }, body: { color: '#475569', lineHeight: 24, textAlign: 'right', marginTop: 8 }, muted: { color: C.muted, fontSize: 13, textAlign: 'right', marginTop: 6 }, big: { color: C.dark, fontSize: 22, fontWeight: '900', textAlign: 'right', marginTop: 10 }, line: { flexDirection: 'row-reverse', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border }, field: { marginBottom: 12 }, label: { color: C.ink, fontWeight: '800', textAlign: 'right', marginBottom: 6 }, input: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.border, borderRadius: 12, color: C.ink, paddingHorizontal: 13, paddingVertical: 12, textAlign: 'right' }, multiline: { minHeight: 90, textAlignVertical: 'top' }, option: { padding: 12, borderRadius: 10, backgroundColor: '#fff', marginBottom: 6, borderWidth: 1, borderColor: C.border }, btn: { backgroundColor: C.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 12 }, secondary: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.primary }, danger: { borderColor: '#fecaca', borderWidth: 1 }, btnText: { color: '#fff', fontWeight: '900' }, secondaryText: { color: C.primary }, dangerText: { color: C.danger }, disabled: { opacity: 0.5 } });
