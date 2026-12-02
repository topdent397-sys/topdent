import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from './theme';
import api from './api';

export function ProvinceSelect({ value, onChange, label = 'المحافظة', optional = false }) {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const load = () => {
    setError('');
    api.get('/delivery-rates/provinces').then((r) => setItems(r.provinces || [])).catch(() => setError('تعذر تحميل المحافظات. أعد المحاولة.'));
  };
  useEffect(() => { load(); }, []);
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <Pressable testID="province-select" accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)} style={s.select}>
      <Text style={s.text}>{value || 'اختر المحافظة'}</Text><Ionicons name="chevron-down" size={20} color={colors.primary} />
    </Pressable>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <View style={s.overlay}><View style={[s.sheet, { paddingBottom: Math.max(28, insets.bottom) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="إغلاق" onPress={() => setOpen(false)} style={s.close}><Ionicons name="close" size={24} color={colors.ink} /></Pressable>
        <Text style={s.label}>{label}</Text>
        <ScrollView keyboardShouldPersistTaps="handled">
          {error ? <Pressable onPress={load}><Text style={s.error}>{error}</Text></Pressable> : !items.length ? <Text style={s.text}>جارٍ التحميل…</Text> : null}
          {(optional ? [{ id: 'none', name: '' }, ...items] : items).map((item) => <Pressable key={item.id || item.name} accessibilityRole="button" accessibilityState={{ selected: item.name === value }} onPress={() => { onChange(item.name); setOpen(false); }} style={s.option}><Text style={s.text}>{item.name || 'بدون تحديد'}</Text>{item.name === value && <Ionicons name="checkmark" size={22} color={colors.primary} />}</Pressable>)}
        </ScrollView>
      </View></View>
    </Modal>
  </View>;
}

export function TopBar({ navigation }) {
  return <View style={s.bar}>
    <Text style={s.brand}>TopDent</Text>
    <View style={s.actions}>
      <Pressable testID="header-search" accessibilityRole="button" accessibilityLabel="بحث عن منتج" onPress={() => navigation.navigate('Main', { screen: 'Products' })} style={s.icon}><Ionicons name="search-outline" size={24} color={colors.primary} /></Pressable>
      <Pressable testID="header-notifications" accessibilityRole="button" accessibilityLabel="الإشعارات" onPress={() => navigation.navigate('Notifications')} style={s.icon}><Ionicons name="notifications-outline" size={24} color={colors.primary} /></Pressable>
      <Pressable testID="header-account" accessibilityRole="button" accessibilityLabel="حسابي" onPress={() => navigation.navigate('Main', { screen: 'Account' })} style={s.icon}><Ionicons name="person-circle-outline" size={26} color={colors.primary} /></Pressable>
    </View>
  </View>;
}
const s = StyleSheet.create({
  field: { marginBottom: 14 }, label: { textAlign: 'right', color: colors.ink, fontWeight: '700', marginBottom: 8 },
  text: { color: colors.ink, textAlign: 'right', fontSize: 15 },
  select: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '80%', backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 22, paddingBottom: Platform.OS === 'web' ? 34 : 28 },
  close: { padding: 10, alignSelf: 'flex-start' }, option: { minHeight: 50, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  error: { color: colors.danger, padding: 16, textAlign: 'right' },
  bar: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  brand: { color: colors.primary, fontSize: 23, fontWeight: '900' }, actions: { flexDirection: 'row-reverse' }, icon: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }
});
