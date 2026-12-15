import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, I18nManager, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { NavigationContainer, useFocusEffect } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import api, { errorText, onSessionExpired } from './src/api';
import { colors, shadow, softShadow } from './src/theme';
import { FadeInView, ScalePressable, SkeletonBox } from './src/motion';
import { Favorites, ForgotPassword, MoreMenu, NotificationsScreen, OfferDetail, Offers, ProfileScreen, RentalsScreen } from './src/expandedScreens';
import { CompanyProfileScreen, OperationsScreen } from './src/operationsScreens';
import { CommerceCart, CommerceCheckout, CommerceProduct, CommerceProducts, CompanyStrip, ProductCard } from './src/commerceScreens';
import { OrderDetailScreen } from './src/coreAdminScreens';
import { AuthScreen, MerchantRegisterScreen } from './src/authScreens';
import ListingScreen from './src/ListingScreen';
import CustomerDashboard from './src/CustomerDashboard';
import DriverScreen from './src/DriverScreen';
import { TopBar } from './src/ui';
import { BrandMark } from './src/brand';
import { accessFor } from './src/domain.cjs';

I18nManager.allowRTL(true);
const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

function roleLabelFor(user) {
  if (!user) return '';
  const access = accessFor(user);
  if (access.driver) return 'حساب سائق';
  if (access.company) return 'حساب شركة';
  return 'حساب زبون';
}

function Home({ navigation, user }) {
  const { width: windowWidth } = useWindowDimensions();
  const [products, setProducts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [banners, setBanners] = useState([]);
  const [index, setIndex] = useState(0);
  const [bannerWidth, setBannerWidth] = useState(0);
  const [bannerDragging, setBannerDragging] = useState(false);
  const bannerScrollRef = useRef(null);
  const bannerIndexRef = useRef(0);
  const companyFilterKey = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');

  const slideWidth = bannerWidth > 0 ? bannerWidth : Math.max(260, windowWidth - 32);

  const load = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const [p, b, c] = await Promise.all([
        api.get('/mobile/products?limit=8'),
        api.get('/catalog/banners'),
        api.get('/catalog/companies').catch(() => ({ companies: [] })),
      ]);
      setProducts(p.products || []);
      setBanners((b.banners || []).filter((item) => item && item.image_url));
      setIndex(0);
      bannerIndexRef.current = 0;
      setCompanies((c.companies || []).filter((company) => !company.is_personal_seller));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setRefreshing(false);
      setInitialLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const scrollBannerTo = useCallback((nextIndex, animated = true) => {
    if (!banners.length || !slideWidth) return;
    const clamped = Math.max(0, Math.min(banners.length - 1, nextIndex));
    bannerIndexRef.current = clamped;
    setIndex(clamped);
    bannerScrollRef.current?.scrollTo({ x: clamped * slideWidth, animated });
  }, [banners.length, slideWidth]);

  const handleBannerSettled = (event) => {
    if (!slideWidth || !banners.length) {
      setBannerDragging(false);
      return;
    }
    const raw = Math.round(event.nativeEvent.contentOffset.x / slideWidth);
    const clamped = Math.max(0, Math.min(banners.length - 1, raw));
    bannerIndexRef.current = clamped;
    setIndex(clamped);
    setBannerDragging(false);
  };

  const handleBannerLayout = (event) => {
    const measured = Math.round(event.nativeEvent.layout.width);
    if (measured > 0 && measured !== bannerWidth) {
      setBannerWidth(measured);
    }
  };

  useEffect(() => {
    if (!banners.length || !slideWidth) return;
    const clamped = Math.min(bannerIndexRef.current, banners.length - 1);
    bannerIndexRef.current = clamped;
    setIndex(clamped);
    bannerScrollRef.current?.scrollTo({ x: clamped * slideWidth, animated: false });
  }, [banners.length, slideWidth]);

  useEffect(() => {
    if (banners.length < 2 || !slideWidth || bannerDragging) return undefined;
    const timer = setInterval(() => {
      const next = (bannerIndexRef.current + 1) % banners.length;
      scrollBannerTo(next, true);
    }, 4500);
    return () => clearInterval(timer);
  }, [banners.length, slideWidth, bannerDragging, scrollBannerTo]);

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

  const access = accessFor(user);

  const quickActions = [
    ...(!access.driver ? [['Sell', 'اعرض منتجك', 'add-circle-outline', '#eff6ff', colors.primary]] : []),
    ['Offers', 'العروض', 'pricetag-outline', '#fffbeb', '#d97706'],
    ['Rentals', 'الاستئجار', 'repeat-outline', '#ecfdf5', '#059669'],
    ['Favorites', 'المفضلة', 'heart-outline', '#fef2f2', '#e11d48'],
  ];

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.primary} />}
    >
      <TopBar navigation={navigation} roleLabel={roleLabelFor(user)} />

      {/* Clean Search Bar */}
      <ScalePressable scaleTo={0.985} onPress={() => navigation.navigate('Products')} style={s.homeSearchBar}>
        <Ionicons name="search-outline" size={19} color={colors.muted} />
        <Text style={s.homeSearchPlaceholder}>ابحث عن أدوات ومعدات طب الأسنان…</Text>
      </ScalePressable>

      {/* Compact Role Bar for Signed-In Users */}
      {user ? (
        <View style={s.memberStrip}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={s.memberGreeting}>
              مرحباً {String(user.fullName || user.full_name || '').split(' ')[0] || 'بك'}
            </Text>
            <Text numberOfLines={1} style={s.memberSub}>
              {access.driver ? 'تابع مهام التوصيل المسندة إليك' : access.company ? 'أدِر منتجات شركتك والطلبات الواردة' : 'تابع طلباتك وعروضك المفضلة'}
            </Text>
          </View>
          <ScalePressable onPress={() => navigation.navigate('Dashboard')} style={s.memberActionBtn}>
            <Ionicons
              name={access.driver ? 'navigate-outline' : access.company ? 'briefcase-outline' : 'receipt-outline'}
              size={15}
              color="#fff"
            />
            <Text style={s.memberActionText}>
              {access.driver ? 'مهام التوصيل' : access.company ? 'لوحة الشركة' : 'طلباتي'}
            </Text>
          </ScalePressable>
        </View>
      ) : null}

      {error ? (
        <ScalePressable onPress={load} style={s.errorCard}>
          <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
          <Text style={s.errorText}>{error} · اضغط لإعادة المحاولة</Text>
        </ScalePressable>
      ) : null}

      {/* Banner Carousel — Auto-sliding + Manual Swipe Left/Right */}
      {!!banners.length && (
        <View style={s.bannerViewport} onLayout={handleBannerLayout}>
          <ScrollView
            ref={bannerScrollRef}
            style={s.bannerScroll}
            horizontal
            pagingEnabled
            nestedScrollEnabled
            directionalLockEnabled
            decelerationRate="fast"
            bounces={false}
            showsHorizontalScrollIndicator={false}
            onScrollBeginDrag={() => setBannerDragging(true)}
            onScrollEndDrag={handleBannerSettled}
            onMomentumScrollEnd={handleBannerSettled}
          >
            {banners.map((banner, i) => (
              <Pressable
                key={banner.id || `banner-${i}`}
                testID={i === index ? 'home-banner' : undefined}
                accessibilityRole="button"
                accessibilityLabel={banner.title || 'عروض TopDent'}
                onPress={() => openBanner(banner)}
                style={[s.bannerSlide, { width: slideWidth }]}
              >
                <Image
                  source={{ uri: banner.image_url }}
                  style={s.bannerImage}
                  resizeMode="cover"
                />
                {!!banner.title && (
                  <View style={s.caption}>
                    <Text numberOfLines={1} style={s.captionText}>{banner.title}</Text>
                  </View>
                )}
              </Pressable>
            ))}
          </ScrollView>
          {banners.length > 1 && (
            <View style={s.bannerDotsWrap}>
              <View style={s.bannerDots}>
                {banners.map((banner, i) => (
                  <Pressable
                    key={banner.id || i}
                    hitSlop={6}
                    onPress={() => scrollBannerTo(i, true)}
                    style={[s.dot, index === i && s.activeDot]}
                  />
                ))}
              </View>
            </View>
          )}
        </View>
      )}

      {/* Quick Actions */}
      <View style={s.quick}>
        {quickActions.map(([screen, label, icon, bg, tint]) => (
          <ScalePressable key={screen} onPress={() => navigation.navigate(screen)} style={s.quickItem}>
            <View style={[s.quickIconWrap, { backgroundColor: bg }]}>
              <Ionicons name={icon} size={21} color={tint} />
            </View>
            <Text numberOfLines={1} style={s.quickLabel}>{label}</Text>
          </ScalePressable>
        ))}
      </View>

      {/* Companies Strip */}
      <CompanyStrip
        companies={companies}
        title="تسوّق حسب الشركة"
        onSelect={(company) => navigation.navigate('Products', { merchantId: company.id, companyFilterKey: ++companyFilterKey.current })}
      />

      {/* Featured Products — Clean 2-Column Grid */}
      <View>
        <View style={s.sectionRow}>
          <Text style={s.section}>منتجات مختارة لك</Text>
          <Pressable onPress={() => navigation.navigate('Products')}>
            <Text style={s.sectionLink}>عرض الكل ‹</Text>
          </Pressable>
        </View>
        {initialLoading ? (
          <View style={s.grid}>
            {[0, 1, 2, 3].map((k) => <SkeletonBox key={k} height={220} radius={16} style={{ width: '48.2%' }} />)}
          </View>
        ) : (
          <View style={s.grid}>
            {products.map((p) => (
              <ProductCard key={p.id} product={p} catalog onPress={() => navigation.navigate('Product', { id: p.id })} />
            ))}
          </View>
        )}
        {!refreshing && !initialLoading && !products.length && !error && (
          <Text style={s.emptyText}>لا توجد منتجات حالياً.</Text>
        )}
      </View>
    </ScrollView>
  );
}

function Account({ user, logout, navigation }) {
  const access = accessFor(user);
  const fullName = user?.fullName || user?.full_name || user?.email || '';
  const initials = fullName.trim().slice(0, 2).toUpperCase() || 'TD';

  const menuItems = user
    ? [
        [
          'Dashboard',
          access.driver ? 'لوحة السائق ومهام التوصيل' : access.company ? 'لوحة تحكم الشركة' : 'طلباتي ومنتجاتي',
          access.driver ? 'استلام الطلبات والخريطة المباشرة' : access.company ? 'إدارة الطلبات والمنتجات والإحصائيات' : 'تتبع الطلبات والمنتجات المعروضة',
          access.driver ? 'navigate-outline' : access.company ? 'briefcase-outline' : 'receipt-outline',
          '#eff6ff',
          colors.primary,
        ],
        ...(access.company ? [['CompanyProfile', 'بيانات الشركة', 'تحديث معلومات المتجر وسعر الصرف', 'business-outline', '#ecfdf5', '#059669']] : []),
        ['Profile', 'الملف الشخصي والأمان', 'تعديل بياناتك وكلمة المرور', 'person-outline', '#f0f9ff', '#0284c7'],
        ['Notifications', 'الإشعارات', 'التنبيهات وتحديثات الطلبات', 'notifications-outline', '#fffbeb', '#d97706'],
        ['Favorites', 'المفضلة', 'المنتجات المحفوظة', 'heart-outline', '#fef2f2', '#e11d48'],
      ]
    : [];

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <TopBar navigation={navigation} roleLabel={roleLabelFor(user)} />

      {user ? (
        <>
          <FadeInView style={s.profileHero}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>{initials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.profileName}>{fullName}</Text>
              <Text style={s.profileEmail}>{user.email}</Text>
              <View style={s.roleBadge}>
                <Ionicons name="shield-checkmark-outline" size={13} color={colors.primaryDark} />
                <Text style={s.roleBadgeText}>{roleLabelFor(user)}</Text>
              </View>
            </View>
          </FadeInView>

          <FadeInView delay={80} style={s.menuGroup}>
            {menuItems.map(([screen, title, sub, icon, bg, tint]) => (
              <ScalePressable key={screen} onPress={() => navigation.navigate(screen)} style={s.menuItem}>
                <View style={[s.menuIcon, { backgroundColor: bg }]}>
                  <Ionicons name={icon} size={20} color={tint} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.menuTitle}>{title}</Text>
                  <Text style={s.menuSub}>{sub}</Text>
                </View>
                <Ionicons name="chevron-back" size={18} color={colors.muted} />
              </ScalePressable>
            ))}
          </FadeInView>

          <FadeInView delay={130}>
            <ScalePressable onPress={logout} style={s.logoutBtn}>
              <Ionicons name="log-out-outline" size={20} color={colors.danger} />
              <Text style={s.logoutText}>تسجيل الخروج</Text>
            </ScalePressable>
          </FadeInView>
        </>
      ) : (
        <FadeInView style={s.guestCard}>
          <BrandMark size={64} light />
          <Text style={s.guestTitle}>مرحباً بك في TopDent</Text>
          <Text style={s.guestSub}>سجّل الدخول أو أنشئ حساباً لمتابعة طلباتك أو إدارة شركتك أو مهام التوصيل.</Text>
          <ScalePressable onPress={() => navigation.navigate('Auth')} style={s.guestPrimaryBtn}>
            <Ionicons name="log-in-outline" size={19} color="#fff" />
            <Text style={s.guestPrimaryBtnText}>تسجيل الدخول أو إنشاء حساب</Text>
          </ScalePressable>
          <ScalePressable onPress={() => navigation.navigate('MerchantRegister')} style={s.guestSecondaryBtn}>
            <Ionicons name="business-outline" size={18} color={colors.primaryDark} />
            <Text style={s.guestSecondaryBtnText}>تسجيل شركة أو متجر جديد</Text>
          </ScalePressable>
        </FadeInView>
      )}
    </ScrollView>
  );
}

function MainTabs({ user, logout }) {
  const icons = {
    Home: ['home', 'home-outline'],
    Products: ['grid', 'grid-outline'],
    Cart: ['cart', 'cart-outline'],
    More: ['apps', 'apps-outline'],
    Account: ['person-circle', 'person-circle-outline'],
  };

  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '800', marginBottom: 4 },
        tabBarStyle: {
          minHeight: Platform.OS === 'web' ? 84 : 64,
          backgroundColor: colors.card,
          borderTopColor: '#e8edf5',
          borderTopWidth: 1,
          paddingTop: 6,
          ...shadow,
        },
        tabBarIcon: ({ color, size, focused }) => (
          <Ionicons name={focused ? icons[route.name][0] : icons[route.name][1]} color={color} size={focused ? size + 1 : size} />
        ),
      })}
    >
      <Tabs.Screen name="Home" options={{ title: 'الرئيسية' }}>{(props) => <Home {...props} user={user} />}</Tabs.Screen>
      <Tabs.Screen name="Products" component={CommerceProducts} options={{ title: 'المنتجات' }} />
      <Tabs.Screen name="Cart" component={CommerceCart} options={{ title: 'السلة' }} />
      <Tabs.Screen name="More" options={{ title: 'المزيد' }}>{(props) => <MoreMenu {...props} user={user} />}</Tabs.Screen>
      <Tabs.Screen name="Account" options={{ title: 'حسابي' }}>{(props) => <Account {...props} user={user} logout={logout} />}</Tabs.Screen>
    </Tabs.Navigator>
  );
}

class ErrorBoundary extends React.Component {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  render() {
    return this.state.error ? (
      <View style={s.center}>
        <BrandMark size={64} light />
        <Text style={[s.guestTitle, { marginTop: 16 }]}>تعذر عرض الشاشة</Text>
        <ScalePressable style={[s.guestPrimaryBtn, { marginTop: 18, paddingHorizontal: 28 }]} onPress={() => this.setState({ error: false })}>
          <Text style={s.guestPrimaryBtnText}>إعادة المحاولة</Text>
        </ScalePressable>
      </View>
    ) : this.props.children;
  }
}

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const logout = useCallback(async () => {
    setUser(null);
    await AsyncStorage.multiRemove(['token', 'user']);
  }, []);

  useEffect(() => onSessionExpired(logout), [logout]);

  useEffect(() => {
    // Never trust persisted roles. Refresh access before mounting privileged routes.
    AsyncStorage.getItem('token')
      .then(async (token) => {
        if (token) {
          const result = await api.get('/auth/verify');
          setUser(result.user);
        }
      })
      .catch(() => setUser(null))
      .finally(() => setReady(true));
  }, []);

  const access = accessFor(user);
  const protectedScreen = (Component, props, extra = {}) =>
    user ? <Component {...props} {...extra} user={user} /> : <AuthScreen navigation={props.navigation} onLogin={setUser} />;
  const dashboard = access.driver ? DriverScreen : access.company ? OperationsScreen : CustomerDashboard;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <SafeAreaView style={s.root} edges={['top', 'left', 'right', 'bottom']}>
          <StatusBar style="dark" />
          {!ready ? (
            <View style={s.center}>
              <BrandMark size={74} light />
              <Text style={s.splashTitle}>TopDent</Text>
              <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 14 }} />
            </View>
          ) : (
            <NavigationContainer>
              <Stack.Navigator
                screenOptions={{
                  headerShown: true,
                  headerTitleAlign: 'center',
                  headerTintColor: colors.primaryDark,
                  headerTitleStyle: { fontWeight: '900', fontSize: 16, color: colors.ink },
                  headerStyle: { backgroundColor: colors.card },
                  headerShadowVisible: false,
                  headerBackTitle: 'رجوع',
                  animation: 'slide_from_left',
                  contentStyle: { backgroundColor: colors.bg },
                }}
              >
                <Stack.Screen name="Main" options={{ headerShown: false }}>
                  {() => <MainTabs user={user} logout={logout} />}
                </Stack.Screen>
                <Stack.Screen name="Auth" options={{ title: 'الحساب' }}>
                  {({ navigation }) => <AuthScreen navigation={navigation} onLogin={(u) => { setUser(u); navigation.goBack(); }} />}
                </Stack.Screen>
                <Stack.Screen name="Product" component={CommerceProduct} options={{ title: 'تفاصيل المنتج' }} />
                <Stack.Screen name="Checkout" options={{ title: 'إتمام الطلب' }}>
                  {(props) => protectedScreen(CommerceCheckout, props)}
                </Stack.Screen>
                <Stack.Screen name="Sell" options={{ title: 'عرض منتج' }}>
                  {(props) => protectedScreen(ListingScreen, props)}
                </Stack.Screen>
                <Stack.Screen name="Rentals" component={RentalsScreen} options={{ title: 'الاستئجار' }} />
                <Stack.Screen name="Notifications" options={{ title: 'الإشعارات' }}>
                  {(props) => protectedScreen(NotificationsScreen, props)}
                </Stack.Screen>
                <Stack.Screen
                  name="Dashboard"
                  options={{ title: access.driver ? 'مهام التوصيل' : access.company ? 'لوحة الشركة' : 'طلباتي ومنتجاتي' }}
                >
                  {(props) => protectedScreen(dashboard, props)}
                </Stack.Screen>
                <Stack.Screen name="Favorites" options={{ title: 'المفضلة' }}>
                  {(props) => protectedScreen(Favorites, props)}
                </Stack.Screen>
                <Stack.Screen name="Profile" options={{ title: 'الملف الشخصي' }}>
                  {(props) => protectedScreen(ProfileScreen, props, { onLogout: logout })}
                </Stack.Screen>
                <Stack.Screen name="Offers" component={Offers} options={{ title: 'العروض' }} />
                <Stack.Screen name="OfferDetail" component={OfferDetail} options={{ title: 'تفاصيل العرض' }} />
                <Stack.Screen name="ForgotPassword" component={ForgotPassword} options={{ title: 'استعادة الحساب' }} />
                <Stack.Screen name="MerchantRegister" component={MerchantRegisterScreen} options={{ title: 'تسجيل شركة' }} />
                {access.company && (
                  <>
                    <Stack.Screen name="Operations" options={{ title: 'لوحة الشركة' }}>
                      {(props) => <OperationsScreen {...props} user={user} />}
                    </Stack.Screen>
                    <Stack.Screen name="OrderDetail" component={OrderDetailScreen} options={{ title: 'تفاصيل الطلب' }} />
                    <Stack.Screen name="CompanyProfile" component={CompanyProfileScreen} options={{ title: 'بيانات الشركة' }} />
                  </>
                )}
              </Stack.Navigator>
            </NavigationContainer>
          )}
        </SafeAreaView>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingTop: Platform.OS === 'web' ? 67 : 0, paddingBottom: Platform.OS === 'web' ? 34 : 0 },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, padding: 24 },
  splashTitle: { fontSize: 28, fontWeight: '900', color: colors.ink, marginTop: 14 },
  homeSearchBar: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    marginBottom: 14,
  },
  homeSearchPlaceholder: { flex: 1, color: '#94a3b8', fontSize: 13.5, fontWeight: '600', textAlign: 'right' },
  memberStrip: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: '#e5ebf3',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
  },
  memberGreeting: { color: colors.ink, fontSize: 15, fontWeight: '900', textAlign: 'right' },
  memberSub: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 2 },
  memberActionBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
  },
  memberActionText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  errorCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.dangerSoft,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  errorText: { flex: 1, color: colors.danger, fontSize: 13, fontWeight: '700', textAlign: 'right' },
  bannerViewport: {
    height: 178,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 14,
    position: 'relative',
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e5ebf3',
  },
  bannerScroll: { flex: 1, direction: 'ltr' },
  bannerSlide: { height: 178, overflow: 'hidden', position: 'relative' },
  bannerImage: { width: '100%', height: '100%' },
  caption: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.54)',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 24,
  },
  captionText: { color: '#fff', textAlign: 'right', fontWeight: '800', fontSize: 14.5 },
  bannerDotsWrap: {
    position: 'absolute',
    bottom: 8,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  activeDot: { backgroundColor: '#fff', width: 16 },
  quick: { flexDirection: 'row-reverse', gap: 8, marginBottom: 8 },
  quickItem: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 15,
    paddingVertical: 11,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: '#e8edf5',
    ...shadow,
  },
  quickIconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { color: colors.ink, fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  sectionRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 10 },
  section: { color: colors.ink, textAlign: 'right', fontSize: 18, fontWeight: '900' },
  sectionLink: { color: colors.primary, fontSize: 13, fontWeight: '800' },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  emptyText: { color: colors.muted, textAlign: 'center', paddingVertical: 24 },
  profileHero: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#edf2f7',
    ...shadow,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...softShadow,
  },
  avatarText: { color: '#fff', fontSize: 22, fontWeight: '900' },
  profileName: { color: colors.ink, fontSize: 19, fontWeight: '900', textAlign: 'right' },
  profileEmail: { color: colors.muted, fontSize: 13, textAlign: 'right', marginTop: 3 },
  roleBadge: {
    alignSelf: 'flex-end',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    marginTop: 8,
  },
  roleBadgeText: { color: colors.primaryDark, fontSize: 11, fontWeight: '800' },
  menuGroup: { gap: 10 },
  menuItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#edf2f7',
    ...shadow,
  },
  menuIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  menuTitle: { color: colors.ink, fontSize: 15, fontWeight: '900', textAlign: 'right' },
  menuSub: { color: colors.muted, fontSize: 12, textAlign: 'right', marginTop: 3 },
  logoutBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 16,
    paddingVertical: 14,
    marginTop: 18,
  },
  logoutText: { color: colors.danger, fontSize: 15, fontWeight: '900' },
  guestCard: {
    backgroundColor: colors.card,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#edf2f7',
    ...shadow,
  },
  guestTitle: { color: colors.ink, fontSize: 22, fontWeight: '900', textAlign: 'center', marginTop: 12 },
  guestSub: { color: colors.muted, fontSize: 13.5, lineHeight: 22, textAlign: 'center', marginTop: 8, marginBottom: 18 },
  guestPrimaryBtn: {
    width: '100%',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    ...softShadow,
  },
  guestPrimaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  guestSecondaryBtn: {
    width: '100%',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    marginTop: 10,
  },
  guestSecondaryBtnText: { color: colors.primaryDark, fontSize: 14, fontWeight: '800' },
});
