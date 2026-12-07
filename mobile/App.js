import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, I18nManager, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, useFocusEffect } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import api, { errorText, onSessionExpired } from './src/api';
import { colors } from './src/theme';
import { Favorites, ForgotPassword, MoreMenu, NotificationsScreen, OfferDetail, Offers, ProfileScreen, RentalsScreen } from './src/expandedScreens';
import { InvoiceDetail, OperationsScreen } from './src/operationsScreens';
import { CommerceCart, CommerceCheckout, CommerceProduct, CommerceProducts, CompanyStrip, ProductCard } from './src/commerceScreens';
import { AdminFormsScreen } from './src/adminScreens';
import { AdvancedAdminScreen } from './src/advancedAdminScreens';
import { AssignDriverScreen, OrderDetailScreen, ProductEditScreen, RecordDetailScreen, RoleAssignmentScreen } from './src/coreAdminScreens';
import { AuthScreen, MerchantRegisterScreen } from './src/authScreens';
import ListingScreen from './src/ListingScreen';
import CustomerDashboard from './src/CustomerDashboard';
import DriverScreen from './src/DriverScreen';
import { TopBar } from './src/ui';
import { accessFor } from './src/domain.cjs';

I18nManager.allowRTL(true);
const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

function Home({ navigation, user }) {
  const [products, setProducts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [banners, setBanners] = useState([]);
  const [index, setIndex] = useState(0);
  const [bannerWidth, setBannerWidth] = useState(0);
  const [bannerDragging, setBannerDragging] = useState(false);
  const bannerScrollRef = useRef(null);
  const bannerWidthRef = useRef(0);
  const bannerIndexRef = useRef(0);
  const companyFilterKey = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setRefreshing(true); setError('');
    try {
      const [p, b, c] = await Promise.all([api.get('/mobile/products?limit=8'), api.get('/catalog/banners'), api.get('/catalog/companies').catch(() => ({ companies: [] }))]);
      setProducts(p.products || []); setBanners(b.banners || []); setIndex(0); bannerIndexRef.current = 0;
      setCompanies((c.companies || []).filter((company) => !company.is_personal_seller));
    } catch (e) { setError(errorText(e)); } finally { setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const scrollBannerTo = useCallback((rawIndex, logicalIndex, animated = true) => {
    bannerIndexRef.current = logicalIndex;
    setIndex(logicalIndex);
    bannerScrollRef.current?.scrollTo({ x: rawIndex * bannerWidthRef.current, animated });
  }, []);
  const handleBannerSettled = (event) => {
    const width = bannerWidthRef.current;
    if (!width || !banners.length) return;
    const maxIndex = banners.length > 1 ? banners.length + 1 : banners.length - 1;
    const rawIndex = Math.max(0, Math.min(maxIndex, Math.round(event.nativeEvent.contentOffset.x / width)));
    let logicalIndex = rawIndex;
    let snapIndex = rawIndex;
    if (banners.length > 1) {
      if (rawIndex === 0) { logicalIndex = banners.length - 1; snapIndex = banners.length; }
      else if (rawIndex === banners.length + 1) { logicalIndex = 0; snapIndex = 1; }
      else logicalIndex = rawIndex - 1;
    }
    bannerIndexRef.current = logicalIndex;
    setIndex(logicalIndex);
    setBannerDragging(false);
    if (snapIndex !== rawIndex) requestAnimationFrame(() => bannerScrollRef.current?.scrollTo({ x: snapIndex * width, animated: false }));
  };
  const handleBannerLayout = (event) => {
    const width = event.nativeEvent.layout.width;
    bannerWidthRef.current = width;
    setBannerWidth((current) => current === width ? current : width);
  };
  useEffect(() => {
    if (!banners.length || !bannerWidth) return;
    const logicalIndex = Math.min(bannerIndexRef.current, banners.length - 1);
    const rawIndex = banners.length > 1 ? logicalIndex + 1 : logicalIndex;
    bannerIndexRef.current = logicalIndex;
    setIndex(logicalIndex);
    bannerScrollRef.current?.scrollTo({ x: rawIndex * bannerWidth, animated: false });
  }, [banners, bannerWidth]);
  useEffect(() => {
    if (banners.length < 2 || !bannerWidth || bannerDragging) return undefined;
    const timer = setTimeout(() => {
      const current = bannerIndexRef.current;
      const next = (current + 1) % banners.length;
      const rawIndex = next === 0 ? banners.length + 1 : next + 1;
      scrollBannerTo(rawIndex, next, true);
    }, 6000);
    return () => clearTimeout(timer);
  }, [banners.length, bannerWidth, bannerDragging, index, scrollBannerTo]);
  const openBanner = async (banner) => {
    if (banner.product_id) return navigation.navigate('Product', { id: banner.product_id });
    if (banner.offer_id) return navigation.navigate('OfferDetail', { id: banner.offer_id });
    const link = banner.link_url || '';
    const product = link.match(/^\/products\/([^/?#]+)/);
    const offer = link.match(/^\/offers\/([^/?#]+)/);
    if (product) return navigation.navigate('Product', { id: product[1] });
    if (offer) return navigation.navigate('OfferDetail', { id: offer[1] });
    if (/^https?:\/\//i.test(link)) {
      try { await Linking.openURL(link); } catch { Alert.alert('تعذر فتح الرابط', 'حاول مرة أخرى.'); }
      return;
    }
    navigation.navigate('Offers');
  };
  const displayBanners = banners.length > 1 ? [banners[banners.length - 1], ...banners, banners[0]] : banners;
  return <ScrollView style={s.screen} contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
    <TopBar navigation={navigation} />
    <Text style={s.title}>كل ما تحتاجه لطب الأسنان</Text>
    <Text style={s.subtitle}>منتجات جديدة ومستعملة بإدارة TopDent</Text>
    {error ? <Pressable onPress={load}><Text style={s.error}>{error} · إعادة المحاولة</Text></Pressable> : null}
    {!!banners.length && <View style={s.bannerViewport} onLayout={handleBannerLayout}>
      <ScrollView ref={bannerScrollRef} style={{ direction: 'ltr' }} horizontal pagingEnabled bounces={false} showsHorizontalScrollIndicator={false} onScrollBeginDrag={() => setBannerDragging(true)} onScrollEndDrag={handleBannerSettled} onMomentumScrollEnd={handleBannerSettled}>
        {displayBanners.map((banner, rawIndex) => {
          const logicalIndex = banners.length > 1 ? (rawIndex === 0 ? banners.length - 1 : rawIndex === banners.length + 1 ? 0 : rawIndex - 1) : rawIndex;
          const isRealSlide = banners.length < 2 || (rawIndex > 0 && rawIndex <= banners.length);
          return <Pressable key={`${banner.id || 'banner'}-${rawIndex}`} testID={isRealSlide && logicalIndex === index ? 'home-banner' : undefined} accessibilityRole="button" accessibilityLabel={banner.title || 'عروض TopDent'} onPress={() => openBanner(banner)} style={[s.bannerSlide, { width: bannerWidth || '100%' }]}>
            <Image source={{ uri: banner.image_url }} style={s.bannerImage} />
            <View style={s.caption}><Text style={s.captionText}>{banner.title || 'عروض TopDent'}</Text></View>
          </Pressable>;
        })}
      </ScrollView>
      {banners.length > 1 && <View pointerEvents="none" style={s.bannerDots}>{banners.map((banner, i) => <View key={banner.id || i} style={[s.dot, index === i && s.activeDot]} />)}</View>}
    </View>}
    <View style={s.quick}>
      {[...(!accessFor(user).driver ? [['Sell', 'اعرض منتجك', 'add-circle-outline']] : []), ['Offers', 'العروض', 'pricetag-outline'], ['Rentals', 'الاستئجار', 'repeat-outline']].map(([screen, label, icon]) => <Pressable key={screen} onPress={() => navigation.navigate(screen)} style={s.quickItem}><Ionicons name={icon} size={26} color={colors.primary} /><Text style={s.text}>{label}</Text></Pressable>)}
    </View>
    <CompanyStrip companies={companies} title="تسوّق حسب الشركة" onSelect={(company) => navigation.navigate('Products', { merchantId: company.id, companyFilterKey: ++companyFilterKey.current })} />
    <Text style={s.section}>منتجات مختارة لك</Text>
    <View style={s.grid}>{products.map((p) => <ProductCard key={p.id} product={p} onPress={() => navigation.navigate('Product', { id: p.id })} />)}</View>
    {!refreshing && !products.length && !error && <Text style={s.subtitle}>لا توجد منتجات حالياً.</Text>}
  </ScrollView>;
}
function Account({ user, logout, navigation }) {
  return <ScrollView style={s.screen} contentContainerStyle={s.content}>
    <TopBar navigation={navigation} /><Text style={s.title}>حسابي</Text>
    {user ? <><Text style={s.section}>{user.fullName || user.full_name || user.email}</Text><Text style={s.subtitle}>{user.email}</Text>
      {[['Dashboard', accessFor(user).driver ? 'مهام التوصيل' : 'طلباتي ومنتجاتي'], ['Profile', 'الملف الشخصي'], ['Notifications', 'الإشعارات']].map(([screen, text]) => <Pressable key={screen} onPress={() => navigation.navigate(screen)} style={s.menu}><Text style={s.text}>{text}</Text></Pressable>)}
      <Pressable onPress={logout} style={s.menu}><Text style={s.error}>تسجيل الخروج</Text></Pressable>
    </> : <Pressable onPress={() => navigation.navigate('Auth')} style={s.menu}><Text style={s.text}>تسجيل الدخول أو إنشاء حساب</Text></Pressable>}
  </ScrollView>;
}
function MainTabs({ user, logout }) {
  const icons = { Home: 'home-outline', Products: 'grid-outline', Cart: 'cart-outline', More: 'ellipsis-horizontal-circle-outline', Account: 'person-circle-outline' };
  return <Tabs.Navigator screenOptions={({ route }) => ({
    headerShown: false, tabBarActiveTintColor: colors.primary,
    tabBarStyle: { minHeight: Platform.OS === 'web' ? 84 : 60 },
    tabBarIcon: ({ color, size }) => <Ionicons name={icons[route.name]} color={color} size={size} />
  })}>
    <Tabs.Screen name="Home" options={{ title: 'الرئيسية' }}>{(props) => <Home {...props} user={user} />}</Tabs.Screen>
    <Tabs.Screen name="Products" component={CommerceProducts} options={{ title: 'المنتجات' }} />
    <Tabs.Screen name="Cart" component={CommerceCart} options={{ title: 'السلة' }} />
    <Tabs.Screen name="More" options={{ title: 'المزيد' }}>{(props) => <MoreMenu {...props} user={user} />}</Tabs.Screen>
    <Tabs.Screen name="Account" options={{ title: 'حسابي' }}>{(props) => <Account {...props} user={user} logout={logout} />}</Tabs.Screen>
  </Tabs.Navigator>;
}
class ErrorBoundary extends React.Component {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  render() {
    return this.state.error ? <View style={s.center}><Text style={s.title}>تعذر عرض الشاشة</Text><Pressable style={s.menu} onPress={() => this.setState({ error: false })}><Text style={s.text}>إعادة المحاولة</Text></Pressable></View> : this.props.children;
  }
}
export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const logout = useCallback(async () => { setUser(null); await AsyncStorage.multiRemove(['token', 'user']); }, []);
  useEffect(() => onSessionExpired(logout), [logout]);
  useEffect(() => {
    // Never trust persisted roles. Refresh access before mounting privileged routes.
    AsyncStorage.getItem('token').then(async (token) => {
      if (token) { const result = await api.get('/auth/verify'); setUser(result.user); }
    }).catch(() => setUser(null)).finally(() => setReady(true));
  }, []);
  const access = accessFor(user);
  const protectedScreen = (Component, props, extra = {}) => user ? <Component {...props} {...extra} user={user} /> : <AuthScreen navigation={props.navigation} onLogin={setUser} />;
  const dashboard = access.driver ? DriverScreen : access.operations ? OperationsScreen : CustomerDashboard;
  return <SafeAreaProvider><ErrorBoundary><SafeAreaView style={s.root} edges={['top', 'left', 'right', 'bottom']}>
    <StatusBar style="dark" />
    {!ready ? <View style={s.center}><Text style={s.title}>TopDent</Text><Text style={s.subtitle}>جارٍ التحضير…</Text></View> : <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: true, headerTitleAlign: 'center', headerTintColor: colors.primary, headerBackTitle: 'رجوع', contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="Main" options={{ headerShown: false }}>{() => <MainTabs user={user} logout={logout} />}</Stack.Screen>
        <Stack.Screen name="Auth" options={{ title: 'الحساب' }}>{({ navigation }) => <AuthScreen navigation={navigation} onLogin={(u) => { setUser(u); navigation.goBack(); }} />}</Stack.Screen>
        <Stack.Screen name="Product" component={CommerceProduct} options={{ title: 'تفاصيل المنتج' }} />
        <Stack.Screen name="Checkout" options={{ title: 'إتمام الطلب' }}>{(props) => protectedScreen(CommerceCheckout, props)}</Stack.Screen>
        <Stack.Screen name="Sell" options={{ title: 'عرض منتج' }}>{(props) => protectedScreen(ListingScreen, props)}</Stack.Screen>
        <Stack.Screen name="Rentals" component={RentalsScreen} options={{ title: 'الاستئجار' }} />
        <Stack.Screen name="Notifications" options={{ title: 'الإشعارات' }}>{(props) => protectedScreen(NotificationsScreen, props)}</Stack.Screen>
        <Stack.Screen name="Dashboard" options={{ title: access.driver ? 'مهام التوصيل' : 'لوحتي' }}>{(props) => protectedScreen(dashboard, props)}</Stack.Screen>
        <Stack.Screen name="Favorites" options={{ title: 'المفضلة' }}>{(props) => protectedScreen(Favorites, props)}</Stack.Screen>
        <Stack.Screen name="Profile" options={{ title: 'الملف الشخصي' }}>{(props) => protectedScreen(ProfileScreen, props, { onLogout: logout })}</Stack.Screen>
        <Stack.Screen name="Offers" component={Offers} options={{ title: 'العروض' }} />
        <Stack.Screen name="OfferDetail" component={OfferDetail} options={{ title: 'تفاصيل العرض' }} />
        <Stack.Screen name="ForgotPassword" component={ForgotPassword} options={{ title: 'استعادة الحساب' }} />
        <Stack.Screen name="MerchantRegister" component={MerchantRegisterScreen} options={{ title: 'تسجيل شركة' }} />
        {(access.admin || access.company) && <>
          <Stack.Screen name="Operations" options={{ title: 'مساحة التشغيل' }}>{(props) => <OperationsScreen {...props} user={user} />}</Stack.Screen>
          <Stack.Screen name="OrderDetail" component={OrderDetailScreen} options={{ title: 'تفاصيل الطلب' }} />
          <Stack.Screen name="ProductEdit" component={ProductEditScreen} options={{ title: 'تعديل المنتج' }} />
          <Stack.Screen name="RecordDetail" component={RecordDetailScreen} options={{ title: 'التفاصيل' }} />
          <Stack.Screen name="InvoiceDetail" component={InvoiceDetail} options={{ title: 'الفاتورة' }} />
          <Stack.Screen name="AssignDriver" component={AssignDriverScreen} options={{ title: 'تعيين سائق' }} />
        </>}
        {access.admin && <>
          <Stack.Screen name="AdminForms" component={AdminFormsScreen} options={{ title: 'إدارة النظام' }} />
          <Stack.Screen name="AdvancedAdmin" component={AdvancedAdminScreen} options={{ title: 'الإدارة المتقدمة' }} />
          <Stack.Screen name="RoleAssignment" component={RoleAssignmentScreen} options={{ title: 'إدارة الأدوار' }} />
        </>}
      </Stack.Navigator>
    </NavigationContainer>}
  </SafeAreaView></ErrorBoundary></SafeAreaProvider>;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingTop: Platform.OS === 'web' ? 67 : 0, paddingBottom: Platform.OS === 'web' ? 34 : 0 },
  screen: { flex: 1, backgroundColor: colors.bg }, content: { padding: 18, paddingBottom: 28 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 25, fontWeight: '900', textAlign: 'right', color: colors.ink }, subtitle: { color: colors.muted, textAlign: 'right', lineHeight: 23, marginVertical: 10 },
  text: { color: colors.ink, textAlign: 'right', fontWeight: '700' }, section: { color: colors.ink, textAlign: 'right', fontSize: 21, fontWeight: '800', marginVertical: 18 },
  error: { color: colors.danger, textAlign: 'right', paddingVertical: 12 }, grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 },
  bannerViewport: { height: 180, borderRadius: 18, overflow: 'hidden', marginTop: 12, position: 'relative' },
  bannerSlide: { height: '100%', overflow: 'hidden' }, bannerImage: { width: '100%', height: '100%' },
  caption: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.45)', padding: 14 }, captionText: { color: colors.card, textAlign: 'right', fontWeight: '800' },
  bannerDots: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(15,23,42,0.38)' },
  dot: { width: 6, height: 6, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.62)' }, activeDot: { backgroundColor: '#fff', width: 17 },
  quick: { flexDirection: 'row-reverse', gap: 8, marginTop: 12 }, quickItem: { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, alignItems: 'center', gap: 10 },
  menu: { padding: 18, backgroundColor: colors.card, borderRadius: 14, marginVertical: 7 }
});
