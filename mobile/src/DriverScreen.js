import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors, shadow, softShadow, statusPalette } from './theme';
import { FadeInView, PulseDot, ScalePressable, SkeletonBox } from './motion';
import { formatCoords, MapboxRouteMap } from './MapboxView';
import { formatNumber } from './domain.cjs';

const STATUS_LABELS = {
  assigned_to_driver: 'بانتظار استلام المهمة',
  in_delivery: 'قيد التوصيل للزبون',
  arrived: 'وصلت إلى موقع الزبون',
};

const QUICK_MESSAGES = [
  'أنا في الطريق إليكم للاستلام خلال 5–10 دقائق.',
  'وصلت أمام الشركة لاستلام الطلب.',
  'يرجى تجهيز الطلب والتأكد من الفاتورة.',
];

const ISSUE_TYPES = [
  ['customer_unreachable', 'الزبون لا يرد على الهاتف'],
  ['wrong_address', 'العنوان أو الموقع غير دقيق'],
  ['merchant_delay', 'تأخر تجهيز الطلب من الشركة'],
  ['other', 'مشكلة أخرى أثناء التوصيل'],
];

const DELIVERY_STEPS = [
  { key: 'assigned_to_driver', label: '1. استلام' },
  { key: 'in_delivery', label: '2. في الطريق' },
  { key: 'arrived', label: '3. تسليم' },
];

export default function DriverScreen() {
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('all');
  const [liveLocation, setLiveLocation] = useState(null);
  const [trackingOn, setTrackingOn] = useState(false);
  const [available, setAvailable] = useState(true);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [checkedStops, setCheckedStops] = useState({});
  const [proofOrder, setProofOrder] = useState(null);
  const [recipientName, setRecipientName] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [messageOrderId, setMessageOrderId] = useState(null);
  const [messageText, setMessageText] = useState('');
  const [issueOrder, setIssueOrder] = useState(null);
  const [issueType, setIssueType] = useState('customer_unreachable');
  const [issueNotes, setIssueNotes] = useState('');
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
      if (typeof result.driverAvailable === 'boolean') {
        setAvailable(result.driverAvailable);
      }
      if (result.driverLocation && !liveLocation) {
        setLiveLocation(result.driverLocation);
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
      setInitialLoading(false);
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
      speed: Number.isFinite(coords.speed) && coords.speed >= 0 ? coords.speed : null,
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
          ...(!permission.canAskAgain ? [{ text: 'الإعدادات', onPress: () => Linking.openSettings().catch(() => {}) }] : []),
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
          ...(!permission.canAskAgain ? [{ text: 'الإعدادات', onPress: () => Linking.openSettings().catch(() => {}) }] : []),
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

  const toggleAvailability = async () => {
    const next = !available;
    setAvailabilityBusy(true);
    try {
      await api.patch('/mobile/driver/availability', { isAvailable: next });
      setAvailable(next);
    } catch (e) {
      Alert.alert('تعذر تحديث حالة الوردية', errorText(e));
    } finally {
      setAvailabilityBusy(false);
    }
  };

  const toggleCheckItem = (key) => {
    setCheckedStops((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const openGoogleMaps = (lat, lng, addressLabel) => {
    const hasCoords = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && Number(lat) !== 0 && Number(lng) !== 0;
    const url = hasCoords
      ? `https://www.google.com/maps/dir/?api=1&destination=${Number(lat)},${Number(lng)}&travelmode=driving`
      : addressLabel
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressLabel)}`
        : null;
    if (!url) return Alert.alert('لا يوجد موقع', 'إحداثيات أو عنوان الوجهة غير متوفر حالياً.');
    Linking.openURL(url).catch(() => Alert.alert('تعذر فتح خرائط Google', 'تأكد من تثبيت خرائط Google على جهازك.'));
  };

  const update = async (id, action, extraBody = {}) => {
    setBusy(true);
    try {
      await api.post(`/orders/${id}/driver/${action}`, extraBody);
      if (action === 'accept' && !trackingOn) {
        toggleTracking().catch(() => {});
      }
      await load();
    } catch (e) {
      Alert.alert('تعذر تحديث المهمة', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const openProofModal = (order) => {
    setProofOrder(order);
    setRecipientName(order.customer_name || order.customer?.full_name || '');
    setDeliveryNotes('');
  };

  const confirmDeliveryWithProof = async () => {
    if (!proofOrder) return;
    if (!recipientName.trim()) {
      return Alert.alert('اسم المستلم مطلوب', 'اكتب اسم الشخص الذي استلم الطلب لتوثيق التسليم.');
    }
    const target = proofOrder;
    await update(target.id, 'deliver', {
      recipientName: recipientName.trim(),
      notes: deliveryNotes.trim() || undefined,
    });
    setProofOrder(null);
    setRecipientName('');
    setDeliveryNotes('');
    if (navigationOrder?.id === target.id) closeNavigation();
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

  const navigationAction = navigationOrder
    ? ({
        assigned_to_driver: ['accept', 'بدء الطلب والتوجه للاستلام'],
        in_delivery: ['arrive', 'تأكيد الوصول للزبون'],
        arrived: ['deliver', 'تأكيد التسليم النهائي'],
      })[navigationOrder.status]
    : null;

  const runNavigationAction = async () => {
    if (!navigationOrder || !navigationAction) return;
    if (!navigationStarted) return beginNavigation();
    if (navigationAction[0] === 'deliver') {
      openProofModal(navigationOrder);
      return;
    }
    await update(navigationOrder.id, navigationAction[0]);
    setNavigationOrder((currentOrder) => ({
      ...currentOrder,
      status: navigationAction[0] === 'arrive' ? 'arrived' : currentOrder.status,
    }));
  };

  useEffect(() => () => {
    if (watchRef.current) watchRef.current.remove();
  }, []);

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

  const submitIssue = async () => {
    if (!issueOrder) return;
    setBusy(true);
    try {
      await api.post(`/platform/orders/${issueOrder.id}/issues`, {
        issueType,
        notes: issueNotes.trim() || undefined,
      });
      Alert.alert('تم تسجيل البلاغ', 'تم إرسال تقرير المشكلة إلى إدارة المنصة.');
      setIssueOrder(null);
      setIssueNotes('');
    } catch (e) {
      Alert.alert('تعذر تسجيل المشكلة', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const counts = {
    all: items.length,
    assigned_to_driver: items.filter((o) => o.status === 'assigned_to_driver').length,
    in_delivery: items.filter((o) => o.status === 'in_delivery').length,
    arrived: items.filter((o) => o.status === 'arrived').length,
  };

  const visibleItems = filter === 'all' ? items : items.filter((o) => o.status === filter);

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
    >
      {/* Shift Availability Toggle */}
      <FadeInView style={[s.shiftCard, !available && s.shiftCardOff]}>
        <View style={s.shiftLeft}>
          <View style={[s.shiftDot, { backgroundColor: available ? '#10b981' : '#f59e0b' }]} />
          <View style={s.flex}>
            <Text style={s.shiftTitle}>{available ? 'في الوردية — متاح للطلبات' : 'في استراحة — غير متاح حالياً'}</Text>
            <Text style={s.shiftSub}>
              {available ? 'تظهر حالتك للإدارة كسائق جاهز لاستلام مهام جديدة.' : 'لن يتم إسناد طلبات جديدة إليك حتى تعود للوردية.'}
            </Text>
          </View>
        </View>
        <ScalePressable
          disabled={availabilityBusy}
          onPress={toggleAvailability}
          style={[s.shiftBtn, available ? s.shiftBtnPause : s.shiftBtnResume, availabilityBusy && s.disabled]}
        >
          <Ionicons name={available ? 'pause-circle-outline' : 'play-circle-outline'} size={17} color={available ? '#b45309' : '#fff'} />
          <Text style={[s.shiftBtnText, available && s.shiftBtnPauseText]}>
            {availabilityBusy ? '…' : available ? 'أخذ استراحة' : 'بدء الوردية'}
          </Text>
        </ScalePressable>
      </FadeInView>

      {/* Live GPS Hero Card */}
      <FadeInView style={[s.trackingCard, trackingOn && s.trackingCardActive]}>
        <View style={s.trackingTop}>
          <PulseDot active={trackingOn} color="#10b981" size={11} />
          <View style={s.flex}>
            <Text style={s.trackingTitle}>
              {trackingOn ? 'التتبع المباشر مفعّل — أنت متصل الآن' : 'التتبع المباشر لموقع السائق'}
            </Text>
            <Text style={s.trackingSub}>
              {liveLocation
                ? `آخر إحداثيات: ${formatCoords(liveLocation)}`
                : 'فعّل GPS لمشاركة موقعك الحي مع الإدارة والزبائن وحساب المسارات بدقة.'}
            </Text>
          </View>
        </View>
        <ScalePressable onPress={toggleTracking} style={[s.trackBtn, trackingOn && s.trackBtnStop]}>
          <Ionicons name={trackingOn ? 'stop-circle-outline' : 'navigate-circle-outline'} size={19} color="#fff" />
          <Text style={s.trackBtnText}>{trackingOn ? 'إيقاف مشاركة الموقع' : 'تفعيل مشاركة موقعي (GPS)'}</Text>
        </ScalePressable>
      </FadeInView>

      {/* Task Filter Strip */}
      <FadeInView delay={60}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
          {[
            ['all', 'الكل', counts.all],
            ['assigned_to_driver', 'جديدة', counts.assigned_to_driver],
            ['in_delivery', 'قيد التوصيل', counts.in_delivery],
            ['arrived', 'وصلت للزبون', counts.arrived],
          ].map(([key, label, count]) => {
            const active = filter === key;
            return (
              <ScalePressable key={key} onPress={() => setFilter(key)} style={[s.filterChip, active && s.filterChipActive]}>
                <Text style={[s.filterChipText, active && s.filterChipTextActive]}>{label}</Text>
                <View style={[s.filterBadge, active && s.filterBadgeActive]}>
                  <Text style={[s.filterBadgeText, active && s.filterBadgeTextActive]}>{count}</Text>
                </View>
              </ScalePressable>
            );
          })}
        </ScrollView>
      </FadeInView>

      {error ? (
        <Pressable onPress={load} style={s.errorCard}>
          <Text style={s.error}>{error} · إعادة المحاولة</Text>
        </Pressable>
      ) : null}

      {initialLoading ? (
        <View style={{ gap: 12 }}>
          <SkeletonBox height={190} radius={20} />
          <SkeletonBox height={190} radius={20} />
        </View>
      ) : (
        visibleItems.map((order, idx) => {
          const action = ({
            assigned_to_driver: ['accept', 'استلام الطلب وبدء التوجه'],
            in_delivery: ['arrive', 'تأكيد الوصول للزبون'],
            arrived: ['deliver', 'تأكيد التسليم النهائي'],
          })[order.status];
          const route = order.route || order.price_snapshot?.route || order.delivery_rate_snapshot?.route;
          const palette = statusPalette(order.status);
          const stepIndex = order.status === 'arrived' ? 2 : order.status === 'in_delivery' ? 1 : 0;

          return (
            <FadeInView key={order.id} delay={Math.min(idx * 50, 220)} style={s.card}>
              <View style={s.cardHeader}>
                <Text style={s.name}>{order.order_number}</Text>
                <View style={[s.badge, { backgroundColor: palette.bg, borderColor: palette.border }]}>
                  <Text style={[s.badgeText, { color: palette.text }]}>{STATUS_LABELS[order.status] || order.status}</Text>
                </View>
              </View>

              {/* 3-Step Visual Delivery Stepper */}
              <View style={s.stepper}>
                {DELIVERY_STEPS.map((st, sIdx) => {
                  const done = sIdx <= stepIndex;
                  return (
                    <View key={st.key} style={s.stepItem}>
                      <View style={[s.stepCircle, done && s.stepCircleDone]}>
                        {done ? <Ionicons name="checkmark" size={12} color="#fff" /> : <Text style={s.stepNum}>{sIdx + 1}</Text>}
                      </View>
                      <Text style={[s.stepLabel, done && s.stepLabelDone]}>{st.label}</Text>
                    </View>
                  );
                })}
              </View>

              {/* Customer Details Box */}
              <View style={s.infoBox}>
                <View style={s.infoRow}>
                  <Ionicons name="person-outline" size={16} color={colors.primary} />
                  <Text style={s.text}>الزبون: {order.customer_name || order.customer?.full_name || '—'}</Text>
                </View>
                <View style={s.infoRow}>
                  <Ionicons name="location-outline" size={16} color={colors.primary} />
                  <Text style={s.text}>
                    {[order.province || order.customer?.province, order.area, order.address || order.customer?.address].filter(Boolean).join(' — ') || '—'}
                  </Text>
                </View>
                <View style={s.infoRow}>
                  <Ionicons name="call-outline" size={16} color={colors.primary} />
                  <Text style={s.text}>الهاتف: {order.customer_phone || order.customer?.phone || '—'}</Text>
                </View>
                <View style={s.contactRow}>
                  {(order.customer_phone || order.customer?.phone) ? (
                    <ScalePressable onPress={() => openPhone(order.customer_phone || order.customer?.phone)} style={s.contactBtn}>
                      <Ionicons name="call-outline" size={16} color="#047857" />
                      <Text style={s.contactText}>اتصال بالزبون</Text>
                    </ScalePressable>
                  ) : null}
                  {order.customer?.whatsapp ? (
                    <ScalePressable onPress={() => openWhatsApp(order.customer.whatsapp)} style={s.whatsappBtn}>
                      <Ionicons name="logo-whatsapp" size={16} color="#fff" />
                      <Text style={s.whatsappText}>واتساب</Text>
                    </ScalePressable>
                  ) : null}
                  <ScalePressable
                    onPress={() => {
                      const cLoc = route?.customerLocation || order.customer_location || null;
                      const addr = [order.province || order.customer?.province, order.area, order.address || order.customer?.address].filter(Boolean).join(', ');
                      openGoogleMaps(cLoc?.lat, cLoc?.lng, addr);
                    }}
                    style={s.gmapsBtn}
                  >
                    <Ionicons name="map-outline" size={15} color="#1d4ed8" />
                    <Text style={s.gmapsText}>خرائط Google</Text>
                  </ScalePressable>
                </View>
              </View>

              {/* Pickup Stops & Interactive Checklist */}
              {route ? (
                <View style={s.routeBlock}>
                  {(() => {
                    const allCheckKeys = [];
                    (route.pickupStops || []).forEach((stop) => {
                      if (stop.items?.length) {
                        stop.items.forEach((it) => allCheckKeys.push(`${order.id}-${stop.merchantId}-${it.productId || it.name}`));
                      } else {
                        allCheckKeys.push(`${order.id}-stop-${stop.merchantId}-${stop.stopNumber}`);
                      }
                    });
                    const checkedCount = allCheckKeys.filter((k) => checkedStops[k]).length;
                    return (
                      <View style={s.routeMetaHeader}>
                        <View style={s.routeMetaRow}>
                          <Ionicons name="map-outline" size={17} color={colors.primaryDark} />
                          <Text style={s.routeMeta}>
                            {formatNumber(route.totalDistanceKm, { maximumFractionDigits: 1 })} كم · {formatNumber(route.estimatedDurationMin)} د · {formatNumber(route.pickupStops?.length || 1)} نقطة استلام
                          </Text>
                        </View>
                        {allCheckKeys.length > 0 && (
                          <View style={[s.checkProgressPill, checkedCount === allCheckKeys.length && s.checkProgressDone]}>
                            <Ionicons
                              name={checkedCount === allCheckKeys.length ? 'checkmark-done' : 'checkbox-outline'}
                              size={13}
                              color={checkedCount === allCheckKeys.length ? '#047857' : colors.primaryDark}
                            />
                            <Text style={[s.checkProgressText, checkedCount === allCheckKeys.length && { color: '#047857' }]}>
                              استُلم {formatNumber(checkedCount)}/{formatNumber(allCheckKeys.length)}
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })()}
                  {(route.pickupStops || []).map((stop) => {
                    const stopKey = `${order.id}-stop-${stop.merchantId}-${stop.stopNumber}`;
                    return (
                      <View key={`${stop.merchantId}-${stop.stopNumber}`} style={s.stopRow}>
                        <View style={s.stopHeaderRow}>
                          <Text style={s.stopTitle}>نقطة استلام #{formatNumber(stop.stopNumber)}: {stop.companyName}</Text>
                          <ScalePressable
                            onPress={() => openGoogleMaps(stop.location?.lat ?? stop.lat, stop.location?.lng ?? stop.lng, stop.address || stop.companyName)}
                            style={s.gmapsMiniBtn}
                          >
                            <Ionicons name="navigate-outline" size={13} color="#1d4ed8" />
                            <Text style={s.gmapsMiniText}>Google Maps</Text>
                          </ScalePressable>
                        </View>
                        {stop.address ? <Text style={s.stopSub}>{stop.address}</Text> : null}
                        {stop.items?.length ? (
                          <View style={s.checklistWrap}>
                            {stop.items.map((it) => {
                              const itemKey = `${order.id}-${stop.merchantId}-${it.productId || it.name}`;
                              const done = Boolean(checkedStops[itemKey]);
                              return (
                                <Pressable key={itemKey} onPress={() => toggleCheckItem(itemKey)} style={[s.checkItemRow, done && s.checkItemRowDone]}>
                                  <View style={[s.checkSquare, done && s.checkSquareDone]}>
                                    {done && <Ionicons name="checkmark" size={12} color="#fff" />}
                                  </View>
                                  <Text style={[s.checkItemText, done && s.checkItemTextDone]}>
                                    {it.name} × {formatNumber(it.quantity)}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        ) : (
                          <Pressable onPress={() => toggleCheckItem(stopKey)} style={[s.checkItemRow, checkedStops[stopKey] && s.checkItemRowDone]}>
                            <View style={[s.checkSquare, checkedStops[stopKey] && s.checkSquareDone]}>
                              {checkedStops[stopKey] && <Ionicons name="checkmark" size={12} color="#fff" />}
                            </View>
                            <Text style={[s.checkItemText, checkedStops[stopKey] && s.checkItemTextDone]}>تم استلام الطلب من الشركة</Text>
                          </Pressable>
                        )}
                        <View style={s.contactRow}>
                          {stop.phone ? (
                            <ScalePressable onPress={() => openPhone(stop.phone)} style={s.contactBtn}>
                              <Ionicons name="call-outline" size={15} color="#047857" />
                              <Text style={s.contactText}>اتصال بالشركة</Text>
                            </ScalePressable>
                          ) : null}
                          {stop.whatsapp ? (
                            <ScalePressable onPress={() => openWhatsApp(stop.whatsapp)} style={s.whatsappBtn}>
                              <Ionicons name="logo-whatsapp" size={15} color="#fff" />
                              <Text style={s.whatsappText}>واتساب</Text>
                            </ScalePressable>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : order.items?.length ? (
                <View style={s.routeBlock}>
                  <Text style={s.stopTitle}>قائمة تحقق محتويات الطلب</Text>
                  <View style={s.checklistWrap}>
                    {order.items.map((it) => {
                      const itemKey = `${order.id}-item-${it.id || it.product_id || it.product_name}`;
                      const done = Boolean(checkedStops[itemKey]);
                      return (
                        <Pressable key={itemKey} onPress={() => toggleCheckItem(itemKey)} style={[s.checkItemRow, done && s.checkItemRowDone]}>
                          <View style={[s.checkSquare, done && s.checkSquareDone]}>
                            {done && <Ionicons name="checkmark" size={12} color="#fff" />}
                          </View>
                          <Text style={[s.checkItemText, done && s.checkItemTextDone]}>
                            {it.product_name || it.name} × {formatNumber(it.quantity)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Primary Navigation + Direct Action */}
              {action && (
                <View style={s.primaryActions}>
                  <ScalePressable disabled={busy} onPress={() => prepareNavigation(order)} style={[s.navPrimaryBtn, busy && s.disabled]}>
                    <Ionicons name="navigate" size={18} color="#fff" />
                    <Text style={s.buttonText}>
                      {action[0] === 'accept' ? 'فتح الملاحة واستلام الطلب' : `فتح الملاحة — ${action[1]}`}
                    </Text>
                  </ScalePressable>
                  <ScalePressable
                    disabled={busy}
                    onPress={() => (action[0] === 'deliver' ? openProofModal(order) : update(order.id, action[0]))}
                    style={[s.directAdvanceBtn, busy && s.disabled]}
                  >
                    <Ionicons name="checkmark-circle-outline" size={18} color={colors.primaryDark} />
                    <Text style={s.directAdvanceText}>{action[1]} (تأكيد مباشر)</Text>
                  </ScalePressable>
                </View>
              )}

              {/* Expandable Extra Tools */}
              <ScalePressable onPress={() => setActionsOrderId(actionsOrderId === order.id ? null : order.id)} style={s.actionsFab}>
                <Ionicons name={actionsOrderId === order.id ? 'chevron-up' : 'ellipsis-horizontal'} size={18} color={colors.inkSoft} />
                <Text style={s.actionsFabText}>{actionsOrderId === order.id ? 'إخفاء الأدوات الإضافية' : 'أدوات التواصل والإبلاغ'}</Text>
              </ScalePressable>

              {actionsOrderId === order.id ? (
                <View style={s.actionsPanel}>
                  <ScalePressable disabled={busy} onPress={() => notifyCompany(order.id)} style={[s.secondaryBtn, busy && s.disabled]}>
                    <Ionicons name="notifications-outline" size={18} color={colors.primary} />
                    <Text style={s.secondaryBtnText}>إشعار الشركة قبل التوجه للاستلام</Text>
                  </ScalePressable>

                  <ScalePressable
                    disabled={busy}
                    onPress={() => setMessageOrderId(messageOrderId === order.id ? null : order.id)}
                    style={[s.secondaryBtn, busy && s.disabled]}
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.primary} />
                    <Text style={s.secondaryBtnText}>إرسال رسالة سريعة للشركات</Text>
                  </ScalePressable>

                  {messageOrderId === order.id ? (
                    <View style={s.messageBox}>
                      <View style={s.quickMsgs}>
                        {QUICK_MESSAGES.map((tpl) => (
                          <Pressable key={tpl} onPress={() => setMessageText(tpl)} style={s.quickMsgPill}>
                            <Text style={s.quickMsgText}>{tpl}</Text>
                          </Pressable>
                        ))}
                      </View>
                      <TextInput
                        value={messageText}
                        onChangeText={setMessageText}
                        placeholder="اكتب ملاحظة للشركات…"
                        placeholderTextColor={colors.muted}
                        multiline
                        style={s.messageInput}
                      />
                      <ScalePressable
                        disabled={busy || !messageText.trim()}
                        onPress={() => sendMerchantMessage(order.id)}
                        style={[s.navPrimaryBtn, (busy || !messageText.trim()) && s.disabled]}
                      >
                        <Text style={s.buttonText}>إرسال الرسالة</Text>
                      </ScalePressable>
                    </View>
                  ) : null}

                  <ScalePressable
                    disabled={busy}
                    onPress={() => { setIssueOrder(order); setIssueType('customer_unreachable'); setIssueNotes(''); }}
                    style={[s.issueBtn, busy && s.disabled]}
                  >
                    <Ionicons name="warning-outline" size={18} color={colors.danger} />
                    <Text style={s.issueBtnText}>الإبلاغ عن مشكلة في التوصيل</Text>
                  </ScalePressable>
                </View>
              ) : null}
            </FadeInView>
          );
        })
      )}

      {!loading && !initialLoading && !visibleItems.length && !error && (
        <View style={s.emptyBox}>
          <Ionicons name="car-outline" size={44} color={colors.muted} />
          <Text style={s.emptyTitle}>لا توجد مهام توصيل في هذا القسم حالياً</Text>
          <Text style={s.emptySub}>اسحب للأسفل لتحديث المهام المسندة إليك.</Text>
        </View>
      )}

      {/* Proof of Delivery Modal */}
      <Modal visible={Boolean(proofOrder)} transparent animationType="slide" onRequestClose={() => setProofOrder(null)}>
        <View style={s.issueOverlay}>
          <View style={s.issueSheet}>
            <Text style={s.issueTitle}>توثيق تسليم الطلب {proofOrder?.order_number}</Text>
            <Text style={[s.trackingSub, { marginTop: 4, marginBottom: 12 }]}>
              سجّل اسم المستلم وأي ملاحظة لتأكيد إتمام التسليم بنجاح.
            </Text>
            <Text style={s.proofLabel}>اسم المستلم *</Text>
            <TextInput
              value={recipientName}
              onChangeText={setRecipientName}
              placeholder="مثال: د. أحمد محمد أو موظف الاستقبال"
              placeholderTextColor={colors.muted}
              style={[s.messageInput, { minHeight: 46, marginBottom: 10 }]}
            />
            <Text style={s.proofLabel}>ملاحظات التسليم (اختياري)</Text>
            <TextInput
              value={deliveryNotes}
              onChangeText={setDeliveryNotes}
              placeholder="مثال: تم التسليم في العيادة وبحالة ممتازة…"
              placeholderTextColor={colors.muted}
              multiline
              style={s.messageInput}
            />
            <View style={{ flexDirection: 'row-reverse', gap: 8, marginTop: 14 }}>
              <ScalePressable disabled={busy} onPress={confirmDeliveryWithProof} style={[s.navPrimaryBtn, { flex: 1 }, busy && s.disabled]}>
                <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                <Text style={s.buttonText}>{busy ? 'جارٍ التأكيد…' : 'تأكيد التسليم'}</Text>
              </ScalePressable>
              <ScalePressable onPress={() => setProofOrder(null)} style={[s.directAdvanceBtn, { paddingHorizontal: 18 }]}>
                <Text style={s.directAdvanceText}>إلغاء</Text>
              </ScalePressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delivery Issue Modal */}
      <Modal visible={Boolean(issueOrder)} transparent animationType="slide" onRequestClose={() => setIssueOrder(null)}>
        <View style={s.issueOverlay}>
          <View style={s.issueSheet}>
            <Text style={s.issueTitle}>الإبلاغ عن مشكلة في الطلب {issueOrder?.order_number}</Text>
            <View style={{ gap: 7, marginVertical: 12 }}>
              {ISSUE_TYPES.map(([val, label]) => (
                <Pressable
                  key={val}
                  onPress={() => setIssueType(val)}
                  style={[s.issueOption, issueType === val && s.issueOptionActive]}
                >
                  <Text style={[s.issueOptionText, issueType === val && s.issueOptionTextActive]}>{label}</Text>
                  {issueType === val && <Ionicons name="checkmark-circle" size={19} color={colors.primary} />}
                </Pressable>
              ))}
            </View>
            <TextInput
              value={issueNotes}
              onChangeText={setIssueNotes}
              placeholder="ملاحظات إضافية للإدارة (اختياري)…"
              placeholderTextColor={colors.muted}
              multiline
              style={s.messageInput}
            />
            <View style={{ flexDirection: 'row-reverse', gap: 8, marginTop: 12 }}>
              <ScalePressable disabled={busy} onPress={submitIssue} style={[s.navPrimaryBtn, { flex: 1 }, busy && s.disabled]}>
                <Text style={s.buttonText}>{busy ? 'جارٍ الإرسال…' : 'إرسال البلاغ'}</Text>
              </ScalePressable>
              <ScalePressable onPress={() => setIssueOrder(null)} style={[s.directAdvanceBtn, { paddingHorizontal: 18 }]}>
                <Text style={s.directAdvanceText}>إلغاء</Text>
              </ScalePressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Full-Screen Mapbox Navigation Modal */}
      <Modal visible={Boolean(navigationOrder)} animationType="slide" onRequestClose={closeNavigation}>
        {navigationOrder ? (() => {
          const navigationRoute = navigationOrder.route || navigationOrder.price_snapshot?.route || navigationOrder.delivery_rate_snapshot?.route;
          const navigationPhone = navigationOrder.customer_phone || navigationOrder.customer?.phone;
          return (
            <View style={s.navigationScreen}>
              <View style={s.navigationHeader}>
                <Pressable onPress={closeNavigation} style={s.navIconBtn}>
                  <Ionicons name="close" size={23} color={colors.ink} />
                </Pressable>
                <View style={s.flex}>
                  <Text style={s.navigationTitle}>ملاحة الطلب {navigationOrder.order_number}</Text>
                  <Text style={s.navigationSub}>
                    {navigationStarted ? 'التتبع مباشر — تحرك بأمان' : 'المسار جاهز — اضغط بدء عندما تكون مستعداً'}
                  </Text>
                </View>
                <PulseDot active={navigationStarted} color="#ef4444" size={10} />
              </View>
              {navigationRoute ? (
                <View style={s.navigationMap}>
                  <MapboxRouteMap route={navigationRoute} liveDriverLocation={liveLocation || navigationOrder.navigationLocation} navigationMode />
                </View>
              ) : (
                <View style={s.navigationEmpty}>
                  <Text style={s.text}>لا يتوفر مسار للخريطة لهذا الطلب.</Text>
                </View>
              )}
              <View style={s.navigationInfo}>
                <Text style={s.navigationDestination}>الوجهة: {navigationOrder.address || navigationOrder.customer?.address || 'موقع الزبون'}</Text>
                <Text style={s.navigationMeta}>
                  {navigationRoute?.totalDistanceKm || '—'} كم · {navigationRoute?.estimatedDurationMin || '—'} دقيقة تقديرية
                </Text>
              </View>
              <View style={s.navigationBottom}>
                <Pressable onPress={() => setActionsOrderId(actionsOrderId === navigationOrder.id ? null : navigationOrder.id)} style={s.navigationActionFab}>
                  <Ionicons name={actionsOrderId === navigationOrder.id ? 'close' : 'ellipsis-horizontal'} size={22} color="#fff" />
                </Pressable>
                {actionsOrderId === navigationOrder.id ? (
                  <View style={s.navigationActions}>
                    <Pressable
                      onPress={() => {
                        const cLoc = navigationRoute?.customerLocation || navigationOrder.customer_location || null;
                        const addr = [navigationOrder.province || navigationOrder.customer?.province, navigationOrder.area, navigationOrder.address || navigationOrder.customer?.address].filter(Boolean).join(', ');
                        openGoogleMaps(cLoc?.lat, cLoc?.lng, addr);
                      }}
                      style={s.navActionRow}
                    >
                      <Ionicons name="map-outline" size={19} color="#1d4ed8" />
                      <Text style={s.gmapsText}>فتح في خرائط Google</Text>
                    </Pressable>
                    <Pressable disabled={busy} onPress={() => notifyCompany(navigationOrder.id)} style={s.navActionRow}>
                      <Ionicons name="notifications-outline" size={19} color={colors.primary} />
                      <Text style={s.secondaryBtnText}>إشعار الشركات</Text>
                    </Pressable>
                    {navigationPhone ? (
                      <Pressable onPress={() => openPhone(navigationPhone)} style={s.navActionRow}>
                        <Ionicons name="call-outline" size={19} color="#047857" />
                        <Text style={s.contactText}>الاتصال بالزبون</Text>
                      </Pressable>
                    ) : null}
                    {navigationOrder.customer?.whatsapp ? (
                      <Pressable onPress={() => openWhatsApp(navigationOrder.customer.whatsapp)} style={s.navActionRow}>
                        <Ionicons name="logo-whatsapp" size={19} color="#16a34a" />
                        <Text style={s.contactText}>فتح واتساب</Text>
                      </Pressable>
                    ) : null}
                    <Pressable onPress={() => setMessageOrderId(navigationOrder.id)} style={s.navActionRow}>
                      <Ionicons name="chatbubble-ellipses-outline" size={19} color={colors.primary} />
                      <Text style={s.secondaryBtnText}>رسالة للشركات</Text>
                    </Pressable>
                  </View>
                ) : null}
                <ScalePressable disabled={busy} onPress={runNavigationAction} style={[s.navigationStartBtn, busy && s.disabled]}>
                  <Ionicons name={navigationStarted ? 'navigate' : 'play'} size={21} color="#fff" />
                  <Text style={s.buttonText}>{navigationStarted ? (navigationAction?.[1] || 'متابعة الطلب') : 'بدء التتبع والملاحة'}</Text>
                </ScalePressable>
                {messageOrderId === navigationOrder.id ? (
                  <View style={s.navigationMessage}>
                    <TextInput value={messageText} onChangeText={setMessageText} placeholder="اكتب رسالة للشركات…" placeholderTextColor={colors.muted} multiline style={s.messageInput} />
                    <ScalePressable disabled={busy || !messageText.trim()} onPress={() => sendMerchantMessage(navigationOrder.id)} style={[s.navPrimaryBtn, (busy || !messageText.trim()) && s.disabled]}>
                      <Text style={s.buttonText}>إرسال</Text>
                    </ScalePressable>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })() : null}
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 18, paddingBottom: 48 },
  flex: { flex: 1 },
  trackingCard: {
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    ...shadow,
  },
  trackingCardActive: { borderColor: '#10b981', backgroundColor: '#ecfdf5' },
  trackingTop: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  trackingTitle: { color: colors.ink, fontWeight: '900', fontSize: 15, textAlign: 'right' },
  trackingSub: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 3, lineHeight: 19 },
  trackBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 13,
    marginTop: 12,
    ...softShadow,
  },
  trackBtnStop: { backgroundColor: '#047857' },
  trackBtnText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  filterRow: { flexDirection: 'row-reverse', gap: 8, paddingVertical: 4, marginBottom: 12 },
  filterChip: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 99,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  filterChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterChipText: { color: colors.inkSoft, fontWeight: '800', fontSize: 12.5 },
  filterChipTextActive: { color: '#fff' },
  filterBadge: { backgroundColor: '#f1f5f9', borderRadius: 99, paddingHorizontal: 7, paddingVertical: 1 },
  filterBadgeActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  filterBadgeText: { color: colors.inkSoft, fontSize: 11, fontWeight: '900' },
  filterBadgeTextActive: { color: '#fff' },
  card: {
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 22,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#edf2f7',
    ...shadow,
  },
  cardHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  name: { color: colors.primaryDark, textAlign: 'right', fontWeight: '900', fontSize: 17 },
  badge: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  stepper: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  stepItem: { flex: 1, alignItems: 'center', gap: 4 },
  stepCircle: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#cbd5e1', alignItems: 'center', justifyContent: 'center' },
  stepCircleDone: { backgroundColor: colors.primary },
  stepNum: { color: '#fff', fontSize: 11, fontWeight: '900' },
  stepLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  stepLabelDone: { color: colors.primaryDark, fontWeight: '900' },
  infoBox: { backgroundColor: '#fafcff', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#edf2f7', gap: 5 },
  infoRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 7 },
  text: { flex: 1, color: colors.ink, textAlign: 'right', lineHeight: 21, fontSize: 13.5, fontWeight: '600' },
  routeBlock: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  routeMetaRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, marginBottom: 8 },
  routeMeta: { color: colors.primaryDark, fontWeight: '900', fontSize: 13, textAlign: 'right' },
  stopRow: { backgroundColor: '#f8fafc', borderRadius: 14, padding: 11, marginBottom: 7, borderWidth: 1, borderColor: colors.border },
  stopTitle: { color: colors.ink, fontWeight: '900', fontSize: 13.5, textAlign: 'right' },
  stopSub: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 2 },
  stopItem: { color: colors.inkSoft, fontSize: 12.5, textAlign: 'right', marginTop: 3 },
  primaryActions: { gap: 8, marginTop: 12 },
  navPrimaryBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    ...softShadow,
  },
  directAdvanceBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    paddingVertical: 12,
    borderRadius: 14,
  },
  directAdvanceText: { color: colors.primaryDark, fontWeight: '900', fontSize: 13.5 },
  buttonText: { color: '#fff', textAlign: 'center', fontWeight: '900', fontSize: 14 },
  disabled: { opacity: 0.55 },
  contactRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  contactBtn: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: '#86efac', backgroundColor: '#f0fdf4', paddingHorizontal: 11, paddingVertical: 8, borderRadius: 11 },
  contactText: { color: '#047857', fontWeight: '800', fontSize: 12 },
  whatsappBtn: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, backgroundColor: '#16a34a', paddingHorizontal: 11, paddingVertical: 8, borderRadius: 11 },
  whatsappText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  actionsFab: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#f1f5f9',
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 10,
  },
  actionsFabText: { color: colors.inkSoft, fontWeight: '800', fontSize: 12.5 },
  actionsPanel: { marginTop: 8, padding: 10, borderRadius: 14, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: colors.border, gap: 8 },
  secondaryBtn: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: colors.primaryBorder, backgroundColor: '#eff6ff', padding: 12, borderRadius: 12 },
  secondaryBtnText: { color: colors.primaryDark, fontWeight: '800', fontSize: 13 },
  issueBtn: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: '#fecaca', backgroundColor: '#fef2f2', padding: 12, borderRadius: 12 },
  issueBtnText: { color: colors.danger, fontWeight: '800', fontSize: 13 },
  messageBox: { padding: 10, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, gap: 8 },
  quickMsgs: { gap: 6 },
  quickMsgPill: { backgroundColor: '#eff6ff', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  quickMsgText: { color: colors.primaryDark, fontSize: 12, textAlign: 'right', fontWeight: '700' },
  messageInput: { minHeight: 70, backgroundColor: '#fafcff', borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 10, textAlign: 'right', color: colors.ink },
  errorCard: { backgroundColor: colors.dangerSoft, borderRadius: 14, padding: 12, marginBottom: 12 },
  error: { color: colors.danger, textAlign: 'right', fontWeight: '700' },
  emptyBox: { alignItems: 'center', paddingVertical: 46, gap: 8 },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  emptySub: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  issueOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.52)', justifyContent: 'flex-end' },
  issueSheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32 },
  issueTitle: { color: colors.ink, fontSize: 17, fontWeight: '900', textAlign: 'right' },
  issueOption: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', padding: 13, borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fafcff' },
  issueOptionActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  issueOptionText: { color: colors.ink, fontWeight: '700', fontSize: 13.5 },
  issueOptionTextActive: { color: colors.primaryDark, fontWeight: '900' },
  navigationScreen: { flex: 1, backgroundColor: colors.bg },
  navigationHeader: { minHeight: 76, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border },
  navigationTitle: { color: colors.ink, fontSize: 16, fontWeight: '900', textAlign: 'right' },
  navigationSub: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 3 },
  navIconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9' },
  navigationMap: { flex: 1, backgroundColor: '#dbeafe' },
  navigationEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  navigationInfo: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border },
  navigationDestination: { color: colors.ink, fontWeight: '900', textAlign: 'right', fontSize: 13.5 },
  navigationMeta: { color: colors.primaryDark, fontWeight: '800', textAlign: 'right', marginTop: 3, fontSize: 12 },
  navigationBottom: { padding: 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border },
  navigationActionFab: { position: 'absolute', right: 18, top: -25, width: 50, height: 50, borderRadius: 25, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', zIndex: 20, elevation: 7 },
  navigationActions: { marginBottom: 9, padding: 6, borderRadius: 14, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: colors.border },
  navActionRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  navigationStartBtn: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#dc2626', paddingVertical: 15, borderRadius: 15, marginTop: 5 },
  navigationMessage: { marginTop: 8, gap: 8 },
  shiftCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 16,
    padding: 13,
    marginBottom: 12,
  },
  shiftCardOff: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  shiftLeft: { flex: 1, flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  shiftDot: { width: 10, height: 10, borderRadius: 5 },
  shiftTitle: { color: colors.ink, fontSize: 13.5, fontWeight: '900', textAlign: 'right' },
  shiftSub: { color: colors.muted, fontSize: 11.5, textAlign: 'right', marginTop: 2, lineHeight: 16 },
  shiftBtn: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 11 },
  shiftBtnPause: { backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fcd34d' },
  shiftBtnResume: { backgroundColor: '#059669' },
  shiftBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  shiftBtnPauseText: { color: '#b45309' },
  gmapsBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  gmapsText: { color: '#1d4ed8', fontSize: 12, fontWeight: '800' },
  gmapsMiniBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  gmapsMiniText: { color: '#1d4ed8', fontSize: 11, fontWeight: '800' },
  routeMetaHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  checkProgressPill: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eff6ff',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  checkProgressDone: { backgroundColor: '#ecfdf5' },
  checkProgressText: { color: colors.primaryDark, fontSize: 11, fontWeight: '800' },
  stopHeaderRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 },
  checklistWrap: { marginTop: 6, marginBottom: 6, gap: 6 },
  checkItemRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  checkItemRowDone: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  checkSquare: {
    width: 19,
    height: 19,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  checkSquareDone: { backgroundColor: '#10b981', borderColor: '#10b981' },
  checkItemText: { flex: 1, color: colors.ink, fontSize: 12.5, fontWeight: '700', textAlign: 'right' },
  checkItemTextDone: { color: '#047857', textDecorationLine: 'line-through' },
  proofLabel: { color: colors.ink, fontSize: 12.5, fontWeight: '800', textAlign: 'right', marginBottom: 5 },
});
