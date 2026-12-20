import React, { useCallback, useState } from 'react';
import { Alert, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors, shadow, softShadow, statusPalette } from './theme';
import { FadeInView, PulseDot, ScalePressable, SkeletonBox } from './motion';
import { formatNumber, imageUrls, orderBucket } from './domain.cjs';
import { MapboxRouteMap } from './MapboxView';

const STATUS_LABELS = {
  pending: 'بانتظار المراجعة',
  approved: 'معتمد',
  rejected: 'مرفوض',
  inactive: 'غير فعال',
  new: 'بانتظار الموافقة',
  pending_review: 'قيد المراجعة',
  preparing: 'قيد التجهيز',
  ready_for_delivery: 'جاهز للتوصيل',
  assigned_to_driver: 'تم تعيين سائق',
  in_delivery: 'قيد التوصيل',
  arrived: 'السائق وصل لموقعك',
  delivered: 'تم التسليم',
  final_review: 'مراجعة نهائية',
  completed: 'مكتمل',
  cancelled: 'ملغى',
};

const ORDER_STEPS = [
  { key: 'pending', label: 'المراجعة' },
  { key: 'preparing', label: 'التجهيز' },
  { key: 'delivery', label: 'التوصيل' },
  { key: 'completed', label: 'التسليم' },
];

function stepIndexFor(status) {
  if (['completed', 'delivered', 'final_review'].includes(status)) return 3;
  if (['assigned_to_driver', 'in_delivery', 'arrived'].includes(status)) return 2;
  if (['approved', 'preparing', 'ready_for_delivery'].includes(status)) return 1;
  return 0;
}

export default function CustomerDashboard({ navigation }) {
  const [data, setData] = useState({ orders: [], products: [] });
  const [tab, setTab] = useState('delivery');
  const [busy, setBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [trackingModal, setTrackingModal] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);

  const load = useCallback(async (requestedPage = 1) => {
    setBusy(true);
    setError('');
    try {
      const result = await api.get(`/mobile/dashboard?page=${requestedPage}&limit=100`);
      setData((current) =>
        requestedPage === 1
          ? result
          : {
              orders: [...current.orders, ...result.orders].filter((o, i, all) => all.findIndex((x) => x.id === o.id) === i),
              products: [...current.products, ...result.products].filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i),
            }
      );
      setPage(requestedPage);
      setHasMore(result.hasMore === true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
      setInitialLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openTracking = async (order) => {
    setTrackingLoading(true);
    try {
      const tr = await api.get(`/mobile/orders/${order.id}/tracking`);
      setTrackingModal({ order, driverLocation: tr.driverLocation || null, route: tr.route || order.price_snapshot?.route || order.delivery_rate_snapshot?.route || null });
    } catch (e) {
      Alert.alert('تعذر فتح التتبع', errorText(e));
    } finally {
      setTrackingLoading(false);
    }
  };

  const activeOrdersCount = data.orders.filter((o) => ['pending', 'delivery'].includes(orderBucket(o.status))).length;
  const completedOrdersCount = data.orders.filter((o) => orderBucket(o.status) === 'completed').length;

  const tabs = [
    ['delivery', 'قيد التوصيل'],
    ['pending', 'بانتظار الموافقة'],
    ['completed', 'مكتملة'],
    ['products', 'منتجاتي'],
    ['closed', 'ملغاة ومرفوضة'],
  ];

  const items = tab === 'products' ? data.products : data.orders.filter((o) => orderBucket(o.status) === tab);

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={() => load()} tintColor={colors.primary} />}
    >
      {/* KPI Summary Strip */}
      <FadeInView style={s.kpiRow}>
        {[
          ['طلبات نشطة', activeOrdersCount, 'bicycle-outline', '#eff6ff', colors.primary],
          ['مكتملة', completedOrdersCount, 'checkmark-done-outline', '#ecfdf5', '#059669'],
          ['منتجاتي', data.products.length, 'cube-outline', '#fffbeb', '#d97706'],
        ].map(([label, val, icon, bg, tint]) => (
          <View key={label} style={s.kpiCard}>
            <View style={[s.kpiIcon, { backgroundColor: bg }]}>
              <Ionicons name={icon} size={18} color={tint} />
            </View>
            <Text style={s.kpiValue}>{formatNumber(val)}</Text>
            <Text style={s.kpiLabel}>{label}</Text>
          </View>
        ))}
      </FadeInView>

      <FadeInView delay={60}>
        <ScalePressable style={s.sellBtn} onPress={() => navigation.navigate('Sell')}>
          <Ionicons name="add-circle-outline" size={20} color="#fff" />
          <Text style={s.sellBtnText}>اعرض منتجاً جديداً للبيع</Text>
        </ScalePressable>
      </FadeInView>

      {/* Segmented Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
        {tabs.map(([key, label]) => {
          const active = key === tab;
          const count = key === 'products' ? data.products.length : data.orders.filter((o) => orderBucket(o.status) === key).length;
          return (
            <ScalePressable
              key={key}
              accessibilityState={{ selected: active }}
              onPress={() => setTab(key)}
              style={[s.tab, active && s.tabActive]}
            >
              <Text style={[s.tabText, active && s.tabTextActive]}>{label}</Text>
              {count > 0 && (
                <View style={[s.tabBadge, active && s.tabBadgeActive]}>
                  <Text style={[s.tabBadgeText, active && s.tabBadgeTextActive]}>{formatNumber(count)}</Text>
                </View>
              )}
            </ScalePressable>
          );
        })}
      </ScrollView>

      {error ? (
        <Pressable onPress={() => load()} style={s.errorCard}>
          <Text style={s.error}>{error} · إعادة المحاولة</Text>
        </Pressable>
      ) : null}

      {initialLoading ? (
        <View style={{ gap: 12, marginTop: 8 }}>
          <SkeletonBox height={130} radius={18} />
          <SkeletonBox height={130} radius={18} />
        </View>
      ) : (
        items.map((item, idx) => {
          const palette = statusPalette(item.status);
          const isOrder = tab !== 'products';
          const thumb = !isOrder ? imageUrls(item)[0] : null;
          const stepIdx = isOrder ? stepIndexFor(item.status) : 0;
          const isClosed = ['rejected', 'cancelled', 'returned'].includes(item.status);
          const canTrack = isOrder && ['assigned_to_driver', 'in_delivery', 'arrived'].includes(item.status);

          return (
            <FadeInView key={item.id} delay={Math.min(idx * 45, 240)} style={s.card}>
              <View style={s.cardHeader}>
                {thumb ? <Image source={{ uri: thumb }} style={s.thumb} /> : null}
                <View style={{ flex: 1 }}>
                  <View style={s.titleRow}>
                    <Text style={s.name}>{item.name || item.order_number}</Text>
                    <View style={[s.statusPill, { backgroundColor: palette.bg, borderColor: palette.border }]}>
                      <Text style={[s.statusText, { color: palette.text }]}>{STATUS_LABELS[item.status] || item.status}</Text>
                    </View>
                  </View>
                  <Text style={s.price}>
                    {formatNumber(item.price ?? item.total ?? 0)} {item.currency === 'USD' ? '$' : 'ل.س'}
                  </Text>
                </View>
              </View>

              {isOrder && !isClosed && (
                <View style={s.stepper}>
                  {ORDER_STEPS.map((st, sIdx) => {
                    const done = sIdx <= stepIdx;
                    return (
                      <View key={st.key} style={s.stepItem}>
                        <View style={[s.stepDot, done && s.stepDotDone]}>
                          {done && <Ionicons name="checkmark" size={11} color="#fff" />}
                        </View>
                        <Text style={[s.stepLabel, done && s.stepLabelDone]}>{st.label}</Text>
                      </View>
                    );
                  })}
                </View>
              )}

              {item.rejection_reason ? (
                <View style={s.rejectBox}>
                  <Ionicons name="information-circle-outline" size={16} color={colors.danger} />
                  <Text style={s.rejectText}>{item.rejection_reason}</Text>
                </View>
              ) : null}

              {canTrack && (
                <ScalePressable disabled={trackingLoading} onPress={() => openTracking(item)} style={s.trackBtn}>
                  <PulseDot active color="#059669" size={8} />
                  <Text style={s.trackBtnText}>{trackingLoading ? 'جارٍ فتح الخريطة…' : 'تتبع موقع السائق على الخريطة'}</Text>
                </ScalePressable>
              )}

              {tab === 'products' && (
                <ScalePressable onPress={() => navigation.navigate('Sell', { id: item.id })} style={s.editBtn}>
                  <Ionicons name="create-outline" size={17} color={colors.primaryDark} />
                  <Text style={s.editBtnText}>تعديل المنتج وإرسال للمراجعة</Text>
                </ScalePressable>
              )}
            </FadeInView>
          );
        })
      )}

      {!busy && !initialLoading && !error && !items.length && (
        <View style={s.emptyBox}>
          <Ionicons name={tab === 'products' ? 'cube-outline' : 'receipt-outline'} size={40} color={colors.muted} />
          <Text style={s.emptyTitle}>لا توجد عناصر في هذا القسم حالياً</Text>
          <Text style={s.emptySub}>ستظهر طلباتك ومنتجاتك هنا فور إضافتها.</Text>
        </View>
      )}

      {hasMore && (
        <ScalePressable disabled={busy} style={s.sellBtn} onPress={() => load(page + 1)}>
          <Text style={s.sellBtnText}>تحميل المزيد</Text>
        </ScalePressable>
      )}

      {/* Live Tracking Modal */}
      <Modal visible={Boolean(trackingModal)} animationType="slide" onRequestClose={() => setTrackingModal(null)}>
        {trackingModal ? (
          <View style={s.modalScreen}>
            <View style={s.modalHeader}>
              <Pressable onPress={() => setTrackingModal(null)} style={s.closeBtn}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={s.modalTitle}>تتبع الطلب {trackingModal.order.order_number}</Text>
                <Text style={s.modalSub}>
                  {trackingModal.driverLocation ? 'موقع السائق مباشر على الخريطة' : 'السائق في طريقه وسيظهر موقعه الحي فور التفعيل'}
                </Text>
              </View>
              <PulseDot active={Boolean(trackingModal.driverLocation)} color="#10b981" size={10} />
            </View>
            <View style={{ flex: 1 }}>
              {trackingModal.route ? (
                <MapboxRouteMap route={trackingModal.route} liveDriverLocation={trackingModal.driverLocation} height={520} />
              ) : (
                <View style={s.emptyBox}>
                  <Text style={s.emptyTitle}>المسار قيد التحديث</Text>
                </View>
              )}
            </View>
          </View>
        ) : null}
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 18, paddingBottom: 44 },
  kpiRow: { flexDirection: 'row-reverse', gap: 10, marginBottom: 14 },
  kpiCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 13,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#edf2f7',
    ...shadow,
  },
  kpiIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  kpiValue: { color: colors.ink, fontSize: 20, fontWeight: '900' },
  kpiLabel: { color: colors.muted, fontSize: 11, fontWeight: '700', marginTop: 2 },
  sellBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 14,
    marginBottom: 14,
    ...softShadow,
  },
  sellBtnText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  tabs: { flexDirection: 'row-reverse', gap: 8, paddingVertical: 4, marginBottom: 12 },
  tab: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { color: colors.inkSoft, fontWeight: '800', fontSize: 13 },
  tabTextActive: { color: '#fff' },
  tabBadge: { backgroundColor: '#f1f5f9', borderRadius: 99, paddingHorizontal: 7, paddingVertical: 1 },
  tabBadgeActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  tabBadgeText: { color: colors.inkSoft, fontSize: 11, fontWeight: '900' },
  tabBadgeTextActive: { color: '#fff' },
  card: {
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#edf2f7',
    ...shadow,
  },
  cardHeader: { flexDirection: 'row-reverse', gap: 12, alignItems: 'center' },
  thumb: { width: 58, height: 58, borderRadius: 14, backgroundColor: colors.bg },
  titleRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, color: colors.ink, textAlign: 'right', fontWeight: '900', fontSize: 15.5 },
  statusPill: { borderWidth: 1, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 11, fontWeight: '800' },
  price: { color: colors.primaryDark, textAlign: 'right', fontWeight: '900', fontSize: 16, marginTop: 6 },
  stepper: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  stepItem: { alignItems: 'center', gap: 5, flex: 1 },
  stepDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' },
  stepDotDone: { backgroundColor: colors.primary },
  stepLabel: { color: colors.muted, fontSize: 10.5, fontWeight: '700' },
  stepLabelDone: { color: colors.primaryDark, fontWeight: '900' },
  rejectBox: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.dangerSoft,
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
  },
  rejectText: { flex: 1, color: colors.danger, fontSize: 12.5, textAlign: 'right', lineHeight: 19 },
  trackBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 13,
    paddingVertical: 11,
    marginTop: 12,
  },
  trackBtnText: { color: '#047857', fontWeight: '900', fontSize: 13 },
  editBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 13,
    paddingVertical: 11,
    marginTop: 12,
  },
  editBtnText: { color: colors.primaryDark, fontWeight: '900', fontSize: 13 },
  errorCard: { backgroundColor: colors.dangerSoft, borderRadius: 14, padding: 12, marginBottom: 12 },
  error: { color: colors.danger, textAlign: 'right', fontWeight: '700' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 44, gap: 8 },
  emptyTitle: { color: colors.ink, fontWeight: '900', fontSize: 16, textAlign: 'center' },
  emptySub: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  modalScreen: { flex: 1, backgroundColor: colors.bg },
  modalHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  closeBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  modalTitle: { color: colors.ink, fontSize: 16, fontWeight: '900', textAlign: 'right' },
  modalSub: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 2 },
});
