import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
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

  const pushDriverCoords = useCallback(async (coords) => {
    const now = Date.now();
    if (now - lastSentRef.current < 8000) return;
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
        { accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 20 },
        (pos) => { pushDriverCoords(pos.coords); }
      );
      setTrackingOn(true);
    } catch (e) {
      Alert.alert('تعذر تفعيل التتبع', errorText(e));
    }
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
        const driverMarker = liveLocation || order.driver_location || route?.driverOrigin || null;

        return (
          <View key={order.id} style={s.card}>
            <View style={s.cardHeader}>
              <Text style={s.name}>{order.order_number}</Text>
              <Text style={s.badge}>{STATUS_LABELS[order.status] || order.status}</Text>
            </View>

            <Text style={s.text}>الزبون: {order.customer_name || order.customer?.full_name || '—'}</Text>
            <Text style={s.text}>العنوان: {order.province} · {order.address}</Text>
            <Text style={s.text}>الهاتف: {order.customer_phone || order.customer?.phone || '—'}</Text>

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
                  </View>
                ))}
                <MapboxRouteMap route={route} liveDriverLocation={driverMarker} height={240} />
              </View>
            ) : null}

            <Pressable
              disabled={busy}
              onPress={() => notifyCompany(order.id)}
              style={[s.secondaryBtn, busy && s.disabled]}
            >
              <Ionicons name="notifications-outline" size={18} color={colors.primary} />
              <Text style={s.secondaryBtnText}>إشعار الشركة قبل التوجه للاستلام</Text>
            </Pressable>

            {action && (
              <Pressable
                disabled={busy}
                onPress={() => Alert.alert('تأكيد تحديث المهمة', action[1], [
                  { text: 'إلغاء', style: 'cancel' },
                  { text: 'تأكيد', onPress: () => update(order.id, action[0]) }
                ])}
                style={[s.button, busy && s.disabled]}
              >
                <Text style={s.buttonText}>{action[1]}</Text>
              </Pressable>
            )}
          </View>
        );
      })}

      {!loading && !items.length && !error && (
        <Text style={s.text}>لا توجد مهام توصيل مسندة إليك حالياً.</Text>
      )}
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
  stopRow: { backgroundColor: '#f8fafc', borderRadius: 12, padding: 10, marginBottom: 6, borderWidth: 1, borderColor: colors.border },
  stopTitle: { color: colors.ink, fontWeight: '800', fontSize: 13, textAlign: 'right' },
  stopSub: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 2 },
  stopItem: { color: colors.ink, fontSize: 12, textAlign: 'right', marginTop: 2 },
  error: { color: colors.danger, textAlign: 'right', marginBottom: 10 },
  secondaryBtn: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: colors.primary, backgroundColor: '#eff6ff', padding: 12, borderRadius: 12, marginTop: 10 },
  secondaryBtnText: { color: colors.primary, fontWeight: '800', fontSize: 13 },
  button: { backgroundColor: colors.primary, padding: 14, borderRadius: 12, marginTop: 10 },
  buttonText: { color: colors.card, textAlign: 'center', fontWeight: '800' },
  disabled: { opacity: 0.55 }
});
