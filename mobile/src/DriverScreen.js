import React, { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import api, { errorText } from './api';
import { colors } from './theme';

export default function DriverScreen() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const result = await api.get('/orders/driver/assignments'); setItems(result.orders || result.assignments || []); } catch (e) { setError(errorText(e)); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const update = async (id, action) => {
    setBusy(true);
    try { await api.post(`/orders/${id}/driver/${action}`, {}); await load(); } catch (e) { Alert.alert('تعذر تحديث المهمة', errorText(e)); } finally { setBusy(false); }
  };
  return <ScrollView style={s.screen} contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
    <Text style={s.title}>مهام التوصيل الخاصة بي</Text>
    {error ? <Pressable onPress={load}><Text style={s.error}>{error} · إعادة المحاولة</Text></Pressable> : null}
    {items.map((order) => {
      const action = ({ assigned_to_driver: ['accept', 'استلام المهمة'], in_delivery: ['arrive', 'تأكيد الوصول'], arrived: ['deliver', 'تأكيد التسليم'] })[order.status];
      return <View key={order.id} style={s.card}>
        <Text style={s.name}>{order.order_number}</Text><Text style={s.text}>{order.customer_name || order.customer?.full_name}</Text>
        <Text style={s.text}>{order.province} · {order.address}</Text><Text style={s.text}>{order.customer_phone || order.customer?.phone}</Text>
        {action && <Pressable disabled={busy} onPress={() => Alert.alert('تأكيد تحديث المهمة', action[1], [{ text: 'إلغاء', style: 'cancel' }, { text: 'تأكيد', onPress: () => update(order.id, action[0]) }])} style={s.button}><Text style={s.buttonText}>{action[1]}</Text></Pressable>}
      </View>;
    })}
    {!loading && !items.length && !error && <Text style={s.text}>لا توجد مهام توصيل مسندة إليك حالياً.</Text>}
  </ScrollView>;
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg }, content: { padding: 18, paddingBottom: 40 }, title: { color: colors.ink, fontSize: 25, fontWeight: '900', textAlign: 'right', marginBottom: 20 },
  card: { backgroundColor: colors.card, padding: 18, borderRadius: 16, marginBottom: 12 }, name: { color: colors.primary, textAlign: 'right', fontWeight: '800', marginBottom: 10 }, text: { color: colors.ink, textAlign: 'right', lineHeight: 25 },
  error: { color: colors.danger, textAlign: 'right' }, button: { backgroundColor: colors.primary, padding: 14, borderRadius: 12, marginTop: 14 }, buttonText: { color: colors.card, textAlign: 'center', fontWeight: '800' }
});
