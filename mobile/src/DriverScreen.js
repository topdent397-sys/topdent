import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors } from './theme';
import { formatCoords, MapboxRouteMap } from './MapboxView';

const STATUS_LABELS = {
  assigned_to_driver: 'تم التعيين — بانتظار الانطلاق',
  in_delivery: 'قيد التوصيل',
  arrived: 'وصلت إلى موقع الزبون'
};

export default function DriverScreen() {
  const [items, setItems] = useState([]);
  const [liveLocation, setLiveLocation] = useState(null);
  const [trackingOn, setTrackingOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [messageOrderId, setMessageOrderId] = useState(null);
  const [messageText, setMessageText] = useState('');
  const [navigationOrder, setNavigationOrder] = useState(null);
  const [navigationStarted, setNavigationStarted] = useState(false);
  const [actionsOrderId, setActionsOrderId] = useState(null);
  const [error, setError] = useState('');
  const watchRef = useRef(null);
  const lastSentRef = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.get('/orders/driver/assignments');
      setItems(result.orders || result.assignments || []);
      if (result.driverLocation && !liveLocation) {
        setLiveLocation(result.driverLocation);
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [liveLocation]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    if (!trackingOn) return undefined;
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [trackingOn, load]);

  const pushDriverCoords = useCallback(async (coords) => {
    const now = Date.now();
    if (now - lastSentRef.current < 2500) return;
    lastSentRef.current = now;
    const payload = {
      lat: Number(coords.latitude),
      lng: Number(coords.longitude),
      heading: Number.isFinite(coords.heading) && coords.heading >= 0 ? coords.heading : null,
      speed: Number.isFinite(coords.speed) && coords.speed >= 0 ? coords.speed : null
    };
    setLiveLocation({ ...payload, driverName: 'موقعك الحالي' });
    try {
      await api.post('/mobile/driver/location', payload);
    } catch {
      // Keep UI responsive even if a single background ping drops
    }
  }, []);

  const stopTracking = useCallback(() => {
    if (watchRef.current) {
      watchRef.current.remove();
      watchRef.current = null;
    }
    setTrackingOn(false);
  }, []);

  const toggleTracking = async () => {
    if (trackingOn) {
      stopTracking();
      return;
    }
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        return Alert.alert('صلاحية الموقع مطلوبة', 'اسمح للتطبيق بالوصول إلى موقعك لتفعيل نقطة التتبع المباشر للسائق.', [
          { text: 'إلغاء', style: 'cancel' },
          ...(!permission.canAskAgain ? [{ text: 'الإعدادات', onPress: () => Linking.openSettings().catch(() => {}) }] : [])
        ]);
      }
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      lastSentRef.current = 0;
      await pushDriverCoords(current.coords);
      watchRef.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 3000, distanceInterval: 5 },
        (pos) => { pushDriverCoords(pos.coords); }
      );
      setTrackingOn(true);
    } catch (e) {
      Alert.alert('تعذر تفعيل التتبع', errorText(e));
    }
  };

  const prepareNavigation = async (order) => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        return Alert.alert('صلاحية الموقع مطلوبة', 'اسمح للتطبيق بالوصول إلى موقعك لفتح الملاحة وتتبع تقدمك على الطريق.', [
          { text: 'إلغاء', style: 'cancel' },
          ...(!permission.canAskAgain ? [{ text: 'الإعدادات', onPress: () => Linking.openSettings().catch(() => {}) }] : [])
        ]);
      }
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.BestForNavigation });
      const loc = { lat: Number(current.coords.latitude), lng: Number(current.coords.longitude), heading: current.coords.heading };
      setLiveLocation({ ...loc, driverName: 'موقعك الحالي' });
      setNavigationOrder({ ...order, navigationLocation: loc });
      setNavigationStarted(false);
    } catch (e) {
      Alert.alert('تعذر فتح الملاحة', errorText(e));
    }
  };

  const beginNavigation = async () => {
    if (!navigationOrder) return;
    try {
      lastSentRef.current = 0;
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.BestForNavigation });
      await pushDriverCoords(current.coords);
      watchRef.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2500, distanceInterval: 4 },
        (pos) => { pushDriverCoords(pos.coords); }
      );
      setTrackingOn(true);
      setNavigationStarted(true);
      if (navigationOrder.status === 'assigned_to_driver') {
        await update(navigationOrder.id, 'accept');
        setNavigationOrder((currentOrder) => ({ ...currentOrder, status: 'in_delivery' }));
      }
    } catch (e) {
      Alert.alert('تعذر بدء التتبع', errorText(e));
    }
  };

  const closeNavigation = () => {
    if (navigationStarted) stopTracking();
    setNavigationOrder(null);
    setNavigationStarted(false);
  };

  const navigationAction = navigationOrder ? ({ assigned_to_driver: ['accept', 'بدء الطلب والتوجه للاستلام'], in_delivery: ['arrive', 'تأكيد الوصول للزبون'], arrived: ['deliver', 'تأكيد التسليم'] })[navigationOrder.status] : null;

  const runNavigationAction = async () => {
    if (!navigationOrder || !navigationAction) return;
    if (!navigationStarted) return beginNavigation();
    await update(navigationOrder.id, navigationAction[0]);
    if (navigationAction[0] === 'deliver') closeNavigation();
    else setNavigationOrder((currentOrder) => ({ ...currentOrder, status: navigationAction[0] === 'arrive' ? 'arrived' : currentOrder.status }));
  };

  useEffect(() => () => {
    if (watchRef.current) watchRef.current.remove();
  }, []);

  const update = async (id, action) => {
    setBusy(true);
    try {
      await api.post(`/orders/${id}/driver/${action}`, {});
      await load();
    } catch (e) {
      Alert.alert('تعذر تحديث المهمة', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const notifyCompany = async (orderId) => {
    setBusy(true);
    try {
      const res = await api.post(`/orders/${orderId}/driver/notify-pickup`, {});
      Alert.alert('تم إرسال الإشعار', res.message || 'تم إشعار الشركة بأنك في الطريق للاستلام.');
    } catch (e) {
      Alert.alert('تعذر إرسال الإشعار', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const openPhone = (phone) => {
    if (phone) Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('تعذر الاتصال', 'رقم الهاتف غير متاح.'));
  };

  const openWhatsApp = (phone) => {
    if (phone) Linking.openURL(`https://wa.me/${String(phone).replace(/[^0-9]/g, '')}`).catch(() => Alert.alert('تعذر فتح واتساب', 'تأكد من تثبيت واتساب وصحة الرقم.'));
  };

  const sendMerchantMessage = async (orderId) => {
    if (!messageText.trim()) return;
    setBusy(true);
    try {
      const res = await api.post(`/orders/${orderId}/driver/message-merchant`, { message: messageText.trim() });
      Alert.alert('تم الإرسال', res.message || 'تم إرسال الرسالة إلى الشركات.');
      setMessageText('');
      setMessageOrderId(null);
    } catch (e) {
      Alert.alert('تعذر إرسال الرسالة', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <Text style={s.title}>مهام التوصيل والمسار</Text>

      <View style={[s.trackingCard, trackingOn && s.trackingCardActive]}>
        <View style={s.trackingTop}>
          <Ionicons name={trackingOn ? 'radio' : 'locate-outline'} size={22} color={trackingOn ? '#059669' : colors.primary} />
          <View style={s.flex}>
            <Text style={s.trackingTitle}>{trackingOn ? 'نقطة التتبع المباشر مفعّلة' : 'التتبع المباشر لموقع السائق'}</Text>
            <Text style={s.trackingSub}>
              {liveLocation ? `آخر إحداثيات: ${formatCoords(liveLocation)}` : 'فعّل التتبع لمشاركة موقعك الحي على الخريطة وحساب المسارات بدقة.'}
            </Text>
          </View>
        </View>
        <Pressable onPress={toggleTracking} style={[s.trackBtn, trackingOn && s.trackBtnStop]}>
          <Text style={s.trackBtnText}>{trackingOn ? 'إيقاف التتبع المباشر' : 'تفعيل مشاركة موقعي (GPS)'}</Text>
        </Pressable>
      </View>

      {error ? (
        <Pressable onPress={load}>
          <Text style={s.error}>{error} · إعادة المحاولة</Text>
        </Pressable>
      ) : null}

      {items.map((order) => {
        const action = ({
          assigned_to_driver: ['accept', 'استلام المهمة وبدء التوجه'],
          in_delivery: ['arrive', 'تأكيد الوصول للزبون'],
          arrived: ['deliver', 'تأكيد التسليم']
        })[order.status];
        const route = order.route || order.price_snapshot?.route || order.delivery_rate_snapshot?.route;

        return (
          <View key={order.id} style={s.card}>
            <View style={s.cardHeader}>
              <Text style={s.name}>{order.order_number}</Text>
              <Text style={s.badge}>{STATUS_LABELS[order.status] || order.status}</Text>
            </View>

            <Text style={s.text}>الزبون: {order.customer_name || order.customer?.full_name || '—'}</Text>
            <Text style={s.text}>المحافظة: {order.province || order.customer?.province || '—'}</Text>
            <Text style={s.text}>المنطقة: {order.area || '—'}</Text>
            <Text style={s.text}>العنوان التفصيلي: {order.address || order.customer?.address || '—'}</Text>
            <Text style={s.text}>الهاتف: {order.customer_phone || order.customer?.phone || '—'}</Text>
            <View style={s.contactRow}>
              {(order.customer_phone || order.customer?.phone) ? <Pressable onPress={() => openPhone(order.customer_phone || order.customer?.phone)} style={s.contactBtn}><Ionicons name="call-outline" size={17} color="#047857" /><Text style={s.contactText}>اتصال بالزبون</Text></Pressable> : null}
              {order.customer?.whatsapp ? <Pressable onPress={() => openWhatsApp(order.customer.whatsapp)} style={s.whatsappBtn}><Ionicons name="logo-whatsapp" size={17} color="#fff" /><Text style={s.whatsappText}>واتساب</Text></Pressable> : null}
            </View>

            {route ? (
              <View style={s.routeBlock}>
                <Text style={s.routeMeta}>
                  المسافة الإجمالية: {route.totalDistanceKm} كم · الوقت التقديري: {route.estimatedDurationMin} دقيقة
                </Text>
                {(route.pickupStops || []).map((stop) => (
                  <View key={`${stop.merchantId}-${stop.stopNumber}`} style={s.stopRow}>
                    <Text style={s.stopTitle}>نقطة استلام #{stop.stopNumber}: {stop.companyName}</Text>
                    {stop.address ? <Text style={s.stopSub}>{stop.address}</Text> : null}
                    {(stop.items || []).map((it) => (
                      <Text key={it.productId} style={s.stopItem}>• {it.name} × {it.quantity}</Text>
                    ))}
                    <View style={s.contactRow}>
                      {stop.phone ? <Pressable onPress={() => openPhone(stop.phone)} style={s.contactBtn}><Ionicons name="call-outline" size={16} color="#047857" /><Text style={s.contactText}>اتصال بالشركة</Text></Pressable> : null}
                      {stop.whatsapp ? <Pressable onPress={() => openWhatsApp(stop.whatsapp)} style={s.whatsappBtn}><Ionicons name="logo-whatsapp" size={16} color="#fff" /><Text style={s.whatsappText}>واتساب</Text></Pressable> : null}
                    </View>
                  </View>
                ))}
                <View style={s.routeSummary}><Ionicons name="map-outline" size={18} color={colors.primary} /><Text style={s.routeSummaryText}>المسار جاهز — اضغط «فتح الملاحة» لعرض الخريطة بملء الشاشة</Text></View>
              </View>
            ) : null}

            <Pressable onPress={() => setActionsOrderId(actionsOrderId === order.id ? null : order.id)} style={s.actionsFab}>
              <Ionicons name={actionsOrderId === order.id ? 'close' : 'ellipsis-horizontal'} size={20} color="#fff" />
              <Text style={s.actionsFabText}>{actionsOrderId === order.id ? 'إغلاق الخيارات' : 'خيارات الطلب'}</Text>
            </Pressable>

            {actionsOrderId === order.id ? <View style={s.actionsPanel}>
            <Pressable
              disabled={busy}
              onPress={() => notifyCompany(order.id)}
              style={[s.secondaryBtn, busy && s.disabled]}
            >
              <Ionicons name="notifications-outline" size={18} color={colors.primary} />
              <Text style={s.secondaryBtnText}>إشعار الشركة قبل التوجه للاستلام</Text>
            </Pressable>

            <Pressable disabled={busy} onPress={() => setMessageOrderId(messageOrderId === order.id ? null : order.id)} style={[s.secondaryBtn, busy && s.disabled]}>
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.primary} />
              <Text style={s.secondaryBtnText}>إرسال رسالة للشركات</Text>
            </Pressable>
            {messageOrderId === order.id ? (
              <View style={s.messageBox}>
                <TextInput value={messageText} onChangeText={setMessageText} placeholder="اكتب ملاحظة للشركات…" placeholderTextColor={colors.muted} multiline style={s.messageInput} />
                <Pressable disabled={busy || !messageText.trim()} onPress={() => sendMerchantMessage(order.id)} style={[s.button, (busy || !messageText.trim()) && s.disabled]}><Text style={s.buttonText}>إرسال الرسالة</Text></Pressable>
              </View>
            ) : null}
            </View> : null}

            {action && (
              <Pressable
                disabled={busy}
                onPress={() => prepareNavigation(order)}
                style={[s.button, busy && s.disabled]}
              >
                <Text style={s.buttonText}>{action[0] === 'accept' ? 'فتح الملاحة وبدء الطلب' : `فتح الملاحة — ${action[1]}`}</Text>
              </Pressable>
            )}
          </View>
        );
      })}

      {!loading && !items.length && !error && (
        <Text style={s.text}>لا توجد مهام توصيل مسندة إليك حالياً.</Text>
      )}
      <Modal visible={Boolean(navigationOrder)} animationType="slide" onRequestClose={closeNavigation}>
        {navigationOrder ? (() => {
          const navigationRoute = navigationOrder.route || navigationOrder.price_snapshot?.route || navigationOrder.delivery_rate_snapshot?.route;
          const navigationPhone = navigationOrder.customer_phone || navigationOrder.customer?.phone;
          return <View style={s.navigationScreen}>
            <View style={s.navigationHeader}>
              <Pressable onPress={closeNavigation} style={s.navIconBtn}><Ionicons name="close" size={23} color={colors.ink} /></Pressable>
              <View style={s.flex}><Text style={s.navigationTitle}>ملاحة الطلب {navigationOrder.order_number}</Text><Text style={s.navigationSub}>{navigationStarted ? 'التتبع مباشر — تحرك بأمان' : 'المسار جاهز — اضغط بدء عندما تكون مستعداً'}</Text></View>
              <View style={[s.liveDot, navigationStarted && s.liveDotActive]} />
            </View>
            {navigationRoute ? <View style={s.navigationMap}><MapboxRouteMap route={navigationRoute} liveDriverLocation={liveLocation || navigationOrder.navigationLocation} navigationMode /></View> : <View style={s.navigationEmpty}><Text style={s.text}>لا يتوفر مسار للخريطة لهذا الطلب.</Text></View>}
            <View style={s.navigationInfo}><Text style={s.navigationDestination}>الوجهة: {navigationOrder.address || navigationOrder.customer?.address || 'موقع الزبون'}</Text><Text style={s.navigationMeta}>{navigationRoute?.totalDistanceKm || '—'} كم · {navigationRoute?.estimatedDurationMin || '—'} دقيقة تقديرية</Text></View>
            <View style={s.navigationBottom}>
              <Pressable onPress={() => setActionsOrderId(actionsOrderId === navigationOrder.id ? null : navigationOrder.id)} style={s.navigationActionFab}><Ionicons name={actionsOrderId === navigationOrder.id ? 'close' : 'ellipsis-horizontal'} size={22} color="#fff" /></Pressable>
              {actionsOrderId === navigationOrder.id ? <View style={s.navigationActions}><Pressable disabled={busy} onPress={() => notifyCompany(navigationOrder.id)} style={s.navActionRow}><Ionicons name="notifications-outline" size={19} color={colors.primary} /><Text style={s.secondaryBtnText}>إشعار الشركات</Text></Pressable>{navigationPhone ? <Pressable onPress={() => openPhone(navigationPhone)} style={s.navActionRow}><Ionicons name="call-outline" size={19} color="#047857" /><Text style={s.contactText}>الاتصال بالزبون</Text></Pressable> : null}{navigationOrder.customer?.whatsapp ? <Pressable onPress={() => openWhatsApp(navigationOrder.customer.whatsapp)} style={s.navActionRow}><Ionicons name="logo-whatsapp" size={19} color="#16a34a" /><Text style={s.contactText}>فتح واتساب</Text></Pressable> : null}<Pressable onPress={() => setMessageOrderId(navigationOrder.id)} style={s.navActionRow}><Ionicons name="chatbubble-ellipses-outline" size={19} color={colors.primary} /><Text style={s.secondaryBtnText}>رسالة للشركات</Text></Pressable></View> : null}
              <Pressable disabled={busy} onPress={runNavigationAction} style={[s.navigationStartBtn, busy && s.disabled]}><Ionicons name={navigationStarted ? 'navigate' : 'play'} size={21} color="#fff" /><Text style={s.buttonText}>{navigationStarted ? (navigationAction?.[1] || 'متابعة الطلب') : 'بدء التتبع والملاحة'}</Text></Pressable>
              {messageOrderId === navigationOrder.id ? <View style={s.navigationMessage}><TextInput value={messageText} onChangeText={setMessageText} placeholder="اكتب رسالة للشركات…" placeholderTextColor={colors.muted} multiline style={s.messageInput} /><Pressable disabled={busy || !messageText.trim()} onPress={() => sendMerchantMessage(navigationOrder.id)} style={[s.button, (busy || !messageText.trim()) && s.disabled]}><Text style={s.buttonText}>إرسال</Text></Pressable></View> : null}
            </View>
          </View>;
        })() : null}
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 18, paddingBottom: 44 },
  flex: { flex: 1 },
  title: { color: colors.ink, fontSize: 25, fontWeight: '900', textAlign: 'right', marginBottom: 14 },
  trackingCard: { backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: colors.border },
  trackingCardActive: { borderColor: '#10b981', backgroundColor: '#ecfdf5' },
  trackingTop: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  trackingTitle: { color: colors.ink, fontWeight: '800', fontSize: 15, textAlign: 'right' },
  trackingSub: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 3, lineHeight: 19 },
  trackBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 12 },
  trackBtnStop: { backgroundColor: '#047857' },
  trackBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  card: { backgroundColor: colors.card, padding: 16, borderRadius: 16, marginBottom: 14, borderWidth: 1, borderColor: colors.border },
  cardHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  name: { color: colors.primary, textAlign: 'right', fontWeight: '900', fontSize: 16 },
  badge: { backgroundColor: '#eff6ff', color: colors.primaryDark, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, fontSize: 11, fontWeight: '800' },
  text: { color: colors.ink, textAlign: 'right', lineHeight: 24 },
  routeBlock: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  routeMeta: { color: colors.primaryDark, fontWeight: '800', fontSize: 13, textAlign: 'right', marginBottom: 8 },
  routeSummary: { flexDirection: 'row-reverse', alignItems: 'center', gap: 7, padding: 12, borderRadius: 12, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe' },
  routeSummaryText: { flex: 1, color: colors.primaryDark, fontSize: 12, fontWeight: '800', textAlign: 'right' },
  stopRow: { backgroundColor: '#f8fafc', borderRadius: 12, padding: 10, marginBottom: 6, borderWidth: 1, borderColor: colors.border },
  stopTitle: { color: colors.ink, fontWeight: '800', fontSize: 13, textAlign: 'right' },
  stopSub: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 2 },
  stopItem: { color: colors.ink, fontSize: 12, textAlign: 'right', marginTop: 2 },
  error: { color: colors.danger, textAlign: 'right', marginBottom: 10 },
  secondaryBtn: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: colors.primary, backgroundColor: '#eff6ff', padding: 12, borderRadius: 12, marginTop: 10 },
  secondaryBtnText: { color: colors.primary, fontWeight: '800', fontSize: 13 },
  button: { backgroundColor: colors.primary, padding: 14, borderRadius: 12, marginTop: 10 },
  buttonText: { color: colors.card, textAlign: 'center', fontWeight: '800' },
  disabled: { opacity: 0.55 },
  contactRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  contactBtn: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: '#86efac', backgroundColor: '#f0fdf4', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  contactText: { color: '#047857', fontWeight: '800', fontSize: 12 },
  whatsappBtn: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, backgroundColor: '#16a34a', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  whatsappText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  messageBox: { marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: colors.border },
  messageInput: { minHeight: 70, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, textAlign: 'right', color: colors.ink },
  actionsFab: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: '#0f172a', paddingVertical: 11, borderRadius: 12, marginTop: 12 },
  actionsFabText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  actionsPanel: { marginTop: 7, padding: 9, borderRadius: 13, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: colors.border },
  navigationScreen: { flex: 1, backgroundColor: colors.bg },
  navigationHeader: { minHeight: 76, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border },
  navigationTitle: { color: colors.ink, fontSize: 16, fontWeight: '900', textAlign: 'right' },
  navigationSub: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 3 },
  navIconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9' },
  liveDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#94a3b8' },
  liveDotActive: { backgroundColor: '#ef4444' },
  navigationMap: { flex: 1, backgroundColor: '#dbeafe' },
  navigationEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  navigationInfo: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border },
  navigationDestination: { color: colors.ink, fontWeight: '900', textAlign: 'right', fontSize: 13 },
  navigationMeta: { color: colors.primaryDark, fontWeight: '800', textAlign: 'right', marginTop: 3, fontSize: 12 },
  navigationBottom: { padding: 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border },
  navigationActionFab: { position: 'absolute', right: 18, top: -25, width: 50, height: 50, borderRadius: 25, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', zIndex: 20, elevation: 7 },
  navigationActions: { marginBottom: 9, padding: 6, borderRadius: 14, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: colors.border },
  navActionRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  navigationStartBtn: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#dc2626', paddingVertical: 15, borderRadius: 14, marginTop: 5 },
  navigationMessage: { marginTop: 8 }
});
