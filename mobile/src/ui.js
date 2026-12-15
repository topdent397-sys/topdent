import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, shadow } from './theme';
import { BrandMark } from './brand';
import { ScalePressable } from './motion';
import api from './api';

export function ProvinceSelect({ value, onChange, label = 'المحافظة', optional = false }) {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    api.get('/delivery-rates/provinces')
      .then((r) => setItems(r.provinces || []))
      .catch(() => setError('تعذر تحميل المحافظات. أعد المحاولة.'));
  };

  useEffect(() => { load(); }, []);

  const filtered = (optional ? [{ id: 'none', name: '' }, ...items] : items).filter((item) =>
    !query.trim() || (item.name || 'بدون تحديد').includes(query.trim())
  );

  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <ScalePressable
        testID="province-select"
        accessibilityLabel={label}
        onPress={() => { setQuery(''); setOpen(true); }}
        style={[s.select, value && s.selectFilled]}
      >
        <View style={s.selectRight}>
          <Ionicons name="location-outline" size={18} color={colors.primary} />
          <Text style={[s.text, !value && s.placeholder]}>{value || 'اختر المحافظة'}</Text>
        </View>
        <Ionicons name="chevron-down" size={19} color={colors.muted} />
      </ScalePressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={s.overlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setOpen(false)} />
          <View style={[s.sheet, { paddingBottom: Math.max(28, insets.bottom) }]}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>{label}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="إغلاق" onPress={() => setOpen(false)} style={s.close}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <View style={s.searchBox}>
              <Ionicons name="search-outline" size={18} color={colors.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="ابحث عن محافظة…"
                placeholderTextColor={colors.muted}
                style={s.searchInput}
              />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              {error ? (
                <Pressable onPress={load}><Text style={s.error}>{error}</Text></Pressable>
              ) : !items.length ? (
                <Text style={s.loadingText}>جارٍ التحميل…</Text>
              ) : null}
              {filtered.map((item) => {
                const selected = item.name === value;
                return (
                  <Pressable
                    key={item.id || item.name}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => { onChange(item.name); setOpen(false); }}
                    style={[s.option, selected && s.optionSelected]}
                  >
                    <Text style={[s.text, selected && s.optionSelectedText]}>{item.name || 'بدون تحديد'}</Text>
                    {selected && <Ionicons name="checkmark-circle" size={22} color={colors.primary} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function TopBar({ navigation, roleLabel = '' }) {
  return (
    <View style={s.bar}>
      <View style={s.brandWrap}>
        <BrandMark size={38} light />
        <View>
          <Text style={s.brand}>TopDent</Text>
          {roleLabel ? <Text style={s.rolePill}>{roleLabel}</Text> : null}
        </View>
      </View>
      <View style={s.actions}>
        <ScalePressable
          testID="header-search"
          accessibilityLabel="بحث عن منتج"
          onPress={() => navigation.navigate('Main', { screen: 'Products' })}
          style={s.iconBtn}
        >
          <Ionicons name="search-outline" size={21} color={colors.primaryDark} />
        </ScalePressable>
        <ScalePressable
          testID="header-notifications"
          accessibilityLabel="الإشعارات"
          onPress={() => navigation.navigate('Notifications')}
          style={s.iconBtn}
        >
          <Ionicons name="notifications-outline" size={21} color={colors.primaryDark} />
        </ScalePressable>
        <ScalePressable
          testID="header-account"
          accessibilityLabel="حسابي"
          onPress={() => navigation.navigate('Main', { screen: 'Account' })}
          style={s.iconBtn}
        >
          <Ionicons name="person-outline" size={21} color={colors.primaryDark} />
        </ScalePressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  field: { marginBottom: 14 },
  label: { textAlign: 'right', color: colors.ink, fontWeight: '800', fontSize: 13, marginBottom: 7 },
  text: { color: colors.ink, textAlign: 'right', fontSize: 15, fontWeight: '600' },
  placeholder: { color: colors.muted, fontWeight: '500' },
  select: {
    backgroundColor: colors.card,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectFilled: { borderColor: colors.primaryBorder, backgroundColor: '#fafcff' },
  selectRight: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.48)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '80%',
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'web' ? 34 : 28,
  },
  sheetHandle: { width: 42, height: 5, borderRadius: 3, backgroundColor: '#cbd5e1', alignSelf: 'center', marginBottom: 12 },
  sheetHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sheetTitle: { fontSize: 18, fontWeight: '900', color: colors.ink, textAlign: 'right' },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  searchBox: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: { flex: 1, minHeight: 44, textAlign: 'right', color: colors.ink, fontSize: 14 },
  option: {
    minHeight: 50,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 4,
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  optionSelected: { backgroundColor: colors.primarySoft },
  optionSelectedText: { color: colors.primaryDark, fontWeight: '800' },
  loadingText: { color: colors.muted, textAlign: 'center', paddingVertical: 20 },
  error: { color: colors.danger, padding: 16, textAlign: 'right' },
  bar: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  brandWrap: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  brand: { color: colors.ink, fontSize: 21, fontWeight: '900', textAlign: 'right' },
  rolePill: { color: colors.primary, fontSize: 11, fontWeight: '800', textAlign: 'right', marginTop: 1 },
  actions: { flexDirection: 'row-reverse', gap: 8 },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
});
