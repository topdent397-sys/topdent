import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api, { errorText } from './api';
import { colors } from './theme';
import { orderBucket } from './domain.cjs';

export default function CustomerDashboard({ navigation }) {
  const [data, setData] = useState({ orders: [], products: [] });
  const [tab, setTab] = useState('products');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const load = useCallback(async (requestedPage = 1) => {
    setBusy(true); setError('');
    try {
      const result = await api.get(`/mobile/dashboard?page=${requestedPage}&limit=100`);
      setData((current) => requestedPage === 1 ? result : {
        orders: [...current.orders, ...result.orders].filter((o, i, all) => all.findIndex((x) => x.id === o.id) === i),
        products: [...current.products, ...result.products].filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i)
      });
      setPage(requestedPage); setHasMore(result.hasMore === true);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const tabs = [['products', 'منتجاتي'], ['pending', 'بانتظار الموافقة'], ['delivery', 'قيد التوصيل'], ['completed', 'مكتملة'], ['closed', 'ملغاة ومرفوضة']];
  const items = tab === 'products' ? data.products : data.orders.filter((o) => orderBucket(o.status) === tab);
  return <ScrollView style={s.screen} contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={busy} onRefresh={() => load()} />}>
    <Text style={s.title}>طلباتي ومنتجاتي</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>{tabs.map(([key, label]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: key === tab }} onPress={() => setTab(key)} style={[s.tab, key === tab && s.selected]}><Text style={s.text}>{label}</Text></Pressable>)}</ScrollView>
    <Pressable style={s.button} onPress={() => navigation.navigate('Sell')}><Text style={s.buttonText}>عرض منتج جديد للبيع</Text></Pressable>
    {error ? <Pressable onPress={() => load()}><Text style={s.error}>{error} · إعادة المحاولة</Text></Pressable> : null}
    {items.map((item) => <View key={item.id} style={s.card}>
      <Text style={s.name}>{item.name || item.order_number}</Text>
      <Text style={s.text}>{({ pending: 'بانتظار المراجعة', approved: 'معتمد', rejected: 'مرفوض', inactive: 'غير فعال', new: 'بانتظار الموافقة', pending_review: 'قيد المراجعة', in_delivery: 'قيد التوصيل', completed: 'مكتمل', delivered: 'تم التسليم' })[item.status] || item.status}</Text>
      <Text style={s.text}>{Number(item.price ?? item.total ?? 0).toLocaleString('ar-SY')} {item.currency === 'USD' ? '$' : 'ل.س'}</Text>
      {item.rejection_reason && <Text style={s.error}>{item.rejection_reason}</Text>}
      {tab === 'products' && <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Sell', { id: item.id })} style={s.tab}><Text style={s.text}>تعديل وإرسال للمراجعة</Text></Pressable>}
    </View>)}
    {!busy && !error && !items.length && <Text style={s.empty}>لا توجد عناصر في هذا القسم حالياً.</Text>}
    {hasMore && <Pressable disabled={busy} style={s.button} onPress={() => load(page + 1)}><Text style={s.buttonText}>تحميل المزيد من المنتجات والطلبات</Text></Pressable>}
  </ScrollView>;
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg }, content: { padding: 18, paddingBottom: 40 },
  title: { color: colors.ink, textAlign: 'right', fontSize: 25, fontWeight: '900', marginBottom: 18 },
  tabs: { flexDirection: 'row-reverse', gap: 8, paddingVertical: 8 }, tab: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 13, marginVertical: 8 },
  selected: { borderColor: colors.primary }, text: { color: colors.ink, textAlign: 'right', lineHeight: 23 },
  button: { backgroundColor: colors.primary, borderRadius: 12, padding: 15, marginVertical: 12 }, buttonText: { color: colors.card, textAlign: 'center', fontWeight: '800' },
  card: { backgroundColor: colors.card, padding: 16, borderRadius: 16, marginVertical: 8 }, name: { color: colors.ink, textAlign: 'right', fontWeight: '800', fontSize: 17, marginBottom: 8 },
  error: { color: colors.danger, textAlign: 'right', lineHeight: 24, marginVertical: 12 }, empty: { color: colors.muted, textAlign: 'center', padding: 28 }
});
