import React, { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { BrandMark } from './brand';
import { ProvinceSelect } from './ui';
import { colors as C, shadow, softShadow } from './theme';
import { FadeInView, ScalePressable } from './motion';

const ICON_MAP = {
  mail: 'mail-outline',
  lock: 'lock-closed-outline',
  user: 'person-outline',
  phone: 'call-outline',
  location: 'location-outline',
  clinic: 'medkit-outline',
  company: 'business-outline',
  globe: 'globe-outline',
  check: 'checkmark',
  arrow: 'arrow-back',
  plus: 'person-add-outline',
};

function Icon({ name, color = C.primary, size = 19 }) {
  return <Ionicons name={ICON_MAP[name] || 'ellipse-outline'} size={size} color={color} />;
}

function Button({ title, icon = 'arrow', onPress, secondary = false, disabled = false, loading = false }) {
  return (
    <ScalePressable
      disabled={disabled}
      onPress={onPress}
      style={[s.button, secondary && s.secondary, disabled && s.disabled]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={secondary ? C.primary : '#fff'} />
      ) : (
        <Icon name={icon} color={secondary ? C.primary : '#fff'} size={18} />
      )}
      <Text style={[s.buttonText, secondary && s.secondaryText]}>{title}</Text>
    </ScalePressable>
  );
}

function Field({
  label,
  value,
  onChangeText,
  icon,
  placeholder,
  secureTextEntry,
  keyboardType = 'default',
  multiline = false,
  required = true,
  autoCapitalize = 'none',
}) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);

  if (label.startsWith('المحافظة')) {
    return <ProvinceSelect label={label} value={value} onChange={onChangeText} optional={!required} />;
  }

  return (
    <View style={s.field}>
      <Text style={s.label}>
        {label}
        {required ? <Text style={s.required}> *</Text> : null}
      </Text>
      <View style={[s.inputWrap, multiline && s.multilineWrap, focused && s.inputWrapFocused]}>
        <View style={[s.iconBox, focused && s.iconBoxFocused]}>
          <Icon name={icon} color={focused ? C.primaryDark : C.primary} size={18} />
        </View>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={(text) => onChangeText(keyboardType === 'phone-pad' ? text.replace(/[^\d+]/g, '').slice(0, 25) : text)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor="#94a3b8"
          secureTextEntry={Boolean(secureTextEntry && !visible)}
          keyboardType={keyboardType}
          multiline={multiline}
          autoCapitalize={autoCapitalize}
          style={[s.input, multiline && s.multiline]}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
            onPress={() => setVisible((current) => !current)}
            style={s.eyeToggle}
          >
            <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.muted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function PasswordStrength({ password }) {
  if (!password) return null;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  const levels = [
    { label: 'ضعيفة', color: '#ef4444' },
    { label: 'مقبولة', color: '#f59e0b' },
    { label: 'جيدة', color: '#2563eb' },
    { label: 'قوية', color: '#059669' },
  ];
  const level = levels[Math.max(0, Math.min(3, score - 1))] || levels[0];
  return (
    <View style={s.strengthWrap}>
      <View style={s.strengthBars}>
        {[0, 1, 2, 3].map((idx) => (
          <View key={idx} style={[s.strengthBar, idx < score && { backgroundColor: level.color }]} />
        ))}
      </View>
      <Text style={[s.strengthText, { color: level.color }]}>قوة كلمة المرور: {level.label}</Text>
    </View>
  );
}

function CheckRow({ value, onChange, children }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={s.checkRow}>
      <View style={[s.checkbox, value && s.checkboxActive]}>
        {value && <Ionicons name="checkmark" size={14} color="#fff" />}
      </View>
      <Text style={s.checkText}>{children}</Text>
    </Pressable>
  );
}

function Header({ title, subtitle, badge }) {
  return (
    <FadeInView style={s.header}>
      <View style={s.logoRing}>
        <BrandMark size={64} />
      </View>
      {badge ? (
        <View style={s.badgePill}>
          <Ionicons name="sparkles" size={13} color={C.primary} />
          <Text style={s.badgeText}>{badge}</Text>
        </View>
      ) : null}
      <Text style={s.title}>{title}</Text>
      <Text style={s.subtitle}>{subtitle}</Text>
    </FadeInView>
  );
}

const accountInitial = {
  fullName: '',
  email: '',
  password: '',
  passwordConfirmation: '',
  phone: '',
  whatsapp: '',
  province: '',
  area: '',
  address: '',
  universityClinic: '',
  acceptTerms: false,
  acceptPrivacy: false,
};

const companyInitial = {
  companyName: '',
  companyDescription: '',
  logoUrl: '',
  contactEmail: '',
  websiteUrl: '',
};

export function AuthScreen({ navigation, onLogin }) {
  const [mode, setMode] = useState('login');
  const [account, setAccount] = useState(accountInitial);
  const [busy, setBusy] = useState(false);

  const set = (k, v) => setAccount((x) => ({ ...x, [k]: k === 'email' ? v.trim().toLowerCase() : v }));

  const submit = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email.trim())) {
      return Alert.alert('بريد غير صالح', 'أدخل بريداً إلكترونياً صحيحاً.');
    }
    if (mode === 'register' && (account.password.length < 8 || account.password !== account.passwordConfirmation)) {
      return Alert.alert('كلمة المرور غير صالحة', 'تأكد من أن كلمة المرور 8 محارف على الأقل وأن التأكيد مطابق.');
    }
    if (mode === 'register' && account.fullName.trim().split(/\s+/).length < 2) {
      return Alert.alert('الاسم غير مكتمل', 'اكتب اسمك الكامل (اسمان على الأقل).');
    }
    if (mode === 'register' && (!account.acceptTerms || !account.acceptPrivacy)) {
      return Alert.alert('الموافقة مطلوبة', 'يرجى الموافقة على الشروط وسياسة الخصوصية للمتابعة.');
    }
    setBusy(true);
    try {
      const r = mode === 'login'
        ? await api.post('/auth/login', { email: account.email, password: account.password })
        : await api.post('/auth/register', {
            ...account,
            province: account.province?.trim() || undefined,
            area: account.area?.trim() || undefined,
            address: account.address?.trim() || undefined,
            universityClinic: account.universityClinic?.trim() || undefined,
            whatsapp: account.whatsapp?.trim() || undefined,
          });
      await AsyncStorage.multiSet([['token', r.token], ['user', JSON.stringify(r.user)]]);
      onLogin(r.user);
    } catch (e) {
      Alert.alert('تعذر المتابعة', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Header
          badge="منصة TopDent لطب الأسنان"
          title={mode === 'login' ? 'أهلاً بعودتك' : 'إنشاء حساب جديد'}
          subtitle={
            mode === 'login'
              ? 'سجّل الدخول بحسابك كزبون أو شركة أو سائق لمتابعة أعمالك وطلباتك'
              : 'أنشئ حسابك خلال ثوانٍ واستفد من كل خدمات TopDent'
          }
        />

        {/* Animated Segmented Switcher */}
        <FadeInView delay={60} style={s.switcher}>
          {[
            ['login', 'تسجيل الدخول', 'log-in-outline'],
            ['register', 'حساب جديد', 'person-add-outline'],
          ].map(([key, label, icon]) => {
            const active = mode === key;
            return (
              <ScalePressable
                key={key}
                onPress={() => setMode(key)}
                style={[s.switchTab, active && s.switchTabActive]}
              >
                <Ionicons name={icon} size={17} color={active ? '#fff' : C.muted} />
                <Text style={[s.switchTabText, active && s.switchTabTextActive]}>{label}</Text>
              </ScalePressable>
            );
          })}
        </FadeInView>

        {mode === 'login' && (
          <FadeInView delay={100} style={s.rolesStrip}>
            {[
              ['person-outline', 'الزبائن والأطباء'],
              ['business-outline', 'الشركات والمتاجر'],
              ['car-outline', 'سائقو التوصيل'],
            ].map(([icon, text]) => (
              <View key={text} style={s.roleChip}>
                <Ionicons name={icon} size={14} color={C.primary} />
                <Text style={s.roleChipText}>{text}</Text>
              </View>
            ))}
          </FadeInView>
        )}

        {mode === 'register' && (
          <FadeInView delay={90} style={s.section}>
            <View style={s.sectionHeader}>
              <View style={s.stepBadge}><Text style={s.stepBadgeText}>1</Text></View>
              <Text style={s.sectionTitle}>البيانات الشخصية</Text>
            </View>
            <Field label="الاسم الثلاثي" value={account.fullName} onChangeText={(v) => set('fullName', v)} icon="user" placeholder="اكتب اسمك الكامل" autoCapitalize="words" />
            <Field label="رقم الهاتف" value={account.phone} onChangeText={(v) => set('phone', v)} icon="phone" placeholder="09xxxxxxxx" keyboardType="phone-pad" />
            <Field label="رقم واتساب" value={account.whatsapp} onChangeText={(v) => set('whatsapp', v)} icon="phone" placeholder="اختياري" keyboardType="phone-pad" required={false} />
            <Field label="المحافظة (اختياري)" value={account.province} onChangeText={(v) => set('province', v)} icon="location" placeholder="اختر المحافظة" required={false} />
            <Field label="المنطقة / مكان السكن (اختياري)" value={account.area} onChangeText={(v) => set('area', v)} icon="location" placeholder="اكتب المنطقة" required={false} />
            <Field label="الجامعة أو العيادة" value={account.universityClinic} onChangeText={(v) => set('universityClinic', v)} icon="clinic" placeholder="اختياري" required={false} />
            <Field label="العنوان التفصيلي" value={account.address} onChangeText={(v) => set('address', v)} icon="location" placeholder="اختياري" required={false} multiline />
          </FadeInView>
        )}

        <FadeInView delay={130} style={s.section}>
          <View style={s.sectionHeader}>
            {mode === 'register' && <View style={s.stepBadge}><Text style={s.stepBadgeText}>2</Text></View>}
            <Text style={s.sectionTitle}>{mode === 'login' ? 'بيانات الدخول الآمن' : 'الأمان وبيانات الدخول'}</Text>
          </View>
          <Field label="البريد الإلكتروني" value={account.email} onChangeText={(v) => set('email', v)} icon="mail" placeholder="name@example.com" keyboardType="email-address" />
          <Field label="كلمة المرور" value={account.password} onChangeText={(v) => set('password', v)} icon="lock" placeholder="8 محارف على الأقل" secureTextEntry />
          {mode === 'register' && <PasswordStrength password={account.password} />}
          {mode === 'register' && (
            <Field label="تأكيد كلمة المرور" value={account.passwordConfirmation} onChangeText={(v) => set('passwordConfirmation', v)} icon="lock" placeholder="أعد كتابة كلمة المرور" secureTextEntry />
          )}
          {mode === 'login' && (
            <Pressable onPress={() => navigation.navigate('ForgotPassword')} style={s.forgot}>
              <Text style={s.link}>نسيت كلمة المرور؟</Text>
            </Pressable>
          )}
        </FadeInView>

        {mode === 'register' && (
          <FadeInView delay={160} style={s.terms}>
            <CheckRow value={account.acceptTerms} onChange={(v) => set('acceptTerms', v)}>
              أوافق على <Text style={s.link} onPress={() => Linking.openURL('https://topdent-1.onrender.com/terms')}>الشروط والأحكام</Text>.
            </CheckRow>
            <CheckRow value={account.acceptPrivacy} onChange={(v) => set('acceptPrivacy', v)}>
              أوافق على <Text style={s.link} onPress={() => Linking.openURL('https://topdent-1.onrender.com/policy')}>سياسة الخصوصية</Text>.
            </CheckRow>
          </FadeInView>
        )}

        <FadeInView delay={190}>
          <Button
            title={busy ? 'جارٍ المعالجة…' : mode === 'login' ? 'دخول آمن' : 'إنشاء الحساب'}
            icon={mode === 'login' ? 'arrow' : 'plus'}
            onPress={submit}
            disabled={busy}
            loading={busy}
          />
          {mode === 'login' && (
            <View style={s.companyInvite}>
              <View style={s.companyInviteRow}>
                <Ionicons name="business" size={20} color={C.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={s.companyInviteTitle}>هل تمثل شركة أو متجر أدوات أسنان؟</Text>
                  <Text style={s.companyInviteSub}>انضم لشبكة TopDent وابدأ عرض منتجاتك واستقبال الطلبات.</Text>
                </View>
              </View>
              <Button title="تسجيل شركة أو متجر" icon="company" secondary onPress={() => navigation.navigate('MerchantRegister')} />
            </View>
          )}
        </FadeInView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function MerchantRegisterScreen({ navigation }) {
  const [account, setAccount] = useState(accountInitial);
  const [company, setCompany] = useState(companyInitial);
  const [busy, setBusy] = useState(false);

  const setA = (k, v) => setAccount((x) => ({ ...x, [k]: k === 'email' ? v.trim().toLowerCase() : v }));
  const setC = (k, v) => setCompany((x) => ({ ...x, [k]: k === 'contactEmail' ? v.trim().toLowerCase() : v }));

  const submit = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email.trim()) || (company.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(company.contactEmail.trim()))) {
      return Alert.alert('بريد غير صالح', 'أدخل بريداً إلكترونياً صحيحاً.');
    }
    if (account.password.length < 8 || account.password !== account.passwordConfirmation) {
      return Alert.alert('كلمة المرور غير صالحة', 'تأكد من أن كلمة المرور 8 محارف على الأقل وأن التأكيد مطابق.');
    }
    if (account.fullName.trim().split(/\s+/).length < 2) {
      return Alert.alert('الاسم غير مكتمل', 'اكتب اسم المسؤول بالكامل.');
    }
    if (!account.acceptTerms || !account.acceptPrivacy) {
      return Alert.alert('الموافقة مطلوبة', 'يرجى الموافقة على الشروط وسياسة الخصوصية.');
    }
    setBusy(true);
    try {
      const r = await api.post('/auth/register-merchant', {
        account: {
          ...account,
          province: account.province?.trim() || undefined,
          area: account.area?.trim() || undefined,
          address: account.address?.trim() || undefined,
          universityClinic: account.universityClinic?.trim() || undefined,
          whatsapp: account.whatsapp?.trim() || undefined,
        },
        ...company,
        logoUrl: company.logoUrl || null,
        contactEmail: company.contactEmail || null,
        websiteUrl: company.websiteUrl || null,
        companyDescription: company.companyDescription || null,
      });
      Alert.alert('تم إرسال الطلب', r.message || 'سيتم مراجعة طلب الشركة من الإدارة.', [
        { text: 'حسناً', onPress: () => navigation.navigate('Auth') },
      ]);
    } catch (e) {
      Alert.alert('تعذر تسجيل الشركة', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Header
          badge="شركاء TopDent"
          title="تسجيل شركة أو متجر"
          subtitle="سيُرسل طلبك إلى إدارة المنصة للمراجعة السريعة قبل تفعيل لوحة التحكم الخاصة بشركتك"
        />

        <FadeInView delay={80} style={s.section}>
          <View style={s.sectionHeader}>
            <View style={s.stepBadge}><Text style={s.stepBadgeText}>1</Text></View>
            <Text style={s.sectionTitle}>بيانات الحساب المسؤول</Text>
          </View>
          <Field label="الاسم الثلاثي" value={account.fullName} onChangeText={(v) => setA('fullName', v)} icon="user" placeholder="اسم المسؤول الكامل" autoCapitalize="words" />
          <Field label="البريد الإلكتروني" value={account.email} onChangeText={(v) => setA('email', v)} icon="mail" placeholder="name@example.com" keyboardType="email-address" />
          <Field label="رقم الهاتف" value={account.phone} onChangeText={(v) => setA('phone', v)} icon="phone" placeholder="09xxxxxxxx" keyboardType="phone-pad" />
          <Field label="رقم واتساب" value={account.whatsapp} onChangeText={(v) => setA('whatsapp', v)} icon="phone" placeholder="اختياري" keyboardType="phone-pad" required={false} />
          <Field label="المحافظة" value={account.province} onChangeText={(v) => setA('province', v)} icon="location" placeholder="اختر المحافظة" />
          <Field label="المنطقة / مكان السكن" value={account.area} onChangeText={(v) => setA('area', v)} icon="location" placeholder="اكتب المنطقة" />
          <Field label="الجامعة أو العيادة" value={account.universityClinic} onChangeText={(v) => setA('universityClinic', v)} icon="clinic" placeholder="اختياري" required={false} />
          <Field label="العنوان التفصيلي" value={account.address} onChangeText={(v) => setA('address', v)} icon="location" placeholder="اختياري" required={false} multiline />
          <Field label="كلمة المرور" value={account.password} onChangeText={(v) => setA('password', v)} icon="lock" placeholder="8 محارف على الأقل" secureTextEntry />
          <PasswordStrength password={account.password} />
          <Field label="تأكيد كلمة المرور" value={account.passwordConfirmation} onChangeText={(v) => setA('passwordConfirmation', v)} icon="lock" placeholder="أعد كتابة كلمة المرور" secureTextEntry />
        </FadeInView>

        <FadeInView delay={140} style={s.section}>
          <View style={s.sectionHeader}>
            <View style={s.stepBadge}><Text style={s.stepBadgeText}>2</Text></View>
            <Text style={s.sectionTitle}>بيانات الشركة أو المتجر</Text>
          </View>
          <Field label="اسم الشركة" value={company.companyName} onChangeText={(v) => setC('companyName', v)} icon="company" placeholder="اسم الشركة أو المتجر" />
          <Field label="بريد التواصل" value={company.contactEmail} onChangeText={(v) => setC('contactEmail', v)} icon="mail" placeholder="اختياري" keyboardType="email-address" required={false} />
          <Field label="رابط الشعار في التخزين" value={company.logoUrl} onChangeText={(v) => setC('logoUrl', v)} icon="company" placeholder="https://..." required={false} />
          <Field label="الموقع الإلكتروني" value={company.websiteUrl} onChangeText={(v) => setC('websiteUrl', v)} icon="globe" placeholder="https://..." required={false} />
          <Field label="وصف الشركة" value={company.companyDescription} onChangeText={(v) => setC('companyDescription', v)} icon="company" placeholder="اكتب نبذة مختصرة عن منتجاتك" multiline required={false} />
        </FadeInView>

        <FadeInView delay={180} style={s.terms}>
          <CheckRow value={account.acceptTerms} onChange={(v) => setA('acceptTerms', v)}>أوافق على الشروط والأحكام.</CheckRow>
          <CheckRow value={account.acceptPrivacy} onChange={(v) => setA('acceptPrivacy', v)}>أوافق على سياسة الخصوصية.</CheckRow>
        </FadeInView>

        <FadeInView delay={220}>
          <Button
            title={busy ? 'جارٍ إرسال الطلب…' : 'إرسال طلب تسجيل الشركة'}
            icon="company"
            onPress={submit}
            disabled={busy}
            loading={busy}
          />
          <Pressable onPress={() => navigation.goBack()} style={s.switch}>
            <Text style={s.link}>العودة إلى تسجيل الدخول</Text>
          </Pressable>
        </FadeInView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 20, paddingBottom: 52 },
  header: { alignItems: 'center', paddingTop: 12, paddingBottom: 20 },
  logoRing: {
    padding: 8,
    borderRadius: 26,
    backgroundColor: '#eff6ff',
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
    marginBottom: 12,
    ...softShadow,
  },
  badgePill: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    marginBottom: 8,
  },
  badgeText: { color: C.primaryDark, fontSize: 12, fontWeight: '800' },
  title: { color: C.ink, fontSize: 27, fontWeight: '900', textAlign: 'center', marginTop: 4 },
  subtitle: { color: C.muted, fontSize: 13.5, lineHeight: 22, textAlign: 'center', marginTop: 7, maxWidth: 320 },
  switcher: {
    flexDirection: 'row-reverse',
    backgroundColor: '#e2e8f0',
    borderRadius: 16,
    padding: 4,
    marginBottom: 14,
    gap: 4,
  },
  switchTab: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 13,
  },
  switchTabActive: { backgroundColor: C.primary, ...softShadow },
  switchTabText: { color: C.muted, fontWeight: '800', fontSize: 14 },
  switchTabTextActive: { color: '#fff', fontWeight: '900' },
  rolesStrip: { flexDirection: 'row-reverse', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 14 },
  roleChip: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  roleChipText: { color: C.inkSoft, fontSize: 11, fontWeight: '700' },
  section: {
    backgroundColor: C.card,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#edf2f7',
    ...shadow,
  },
  sectionHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: 9, marginBottom: 15 },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: C.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: { color: C.primaryDark, fontWeight: '900', fontSize: 13 },
  sectionTitle: { color: C.ink, fontSize: 17, fontWeight: '900', textAlign: 'right' },
  field: { marginBottom: 13 },
  label: { color: C.ink, fontWeight: '800', fontSize: 13, textAlign: 'right', marginBottom: 7 },
  required: { color: C.danger },
  inputWrap: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: C.border,
    borderRadius: 14,
    backgroundColor: '#fafcff',
    paddingHorizontal: 10,
  },
  inputWrapFocused: { borderColor: C.primary, backgroundColor: '#ffffff' },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  iconBoxFocused: { backgroundColor: '#dbeafe' },
  eyeToggle: { width: 36, height: 42, alignItems: 'center', justifyContent: 'center' },
  multilineWrap: { alignItems: 'flex-start', paddingTop: 6 },
  input: { flex: 1, color: C.ink, paddingVertical: 12, paddingHorizontal: 6, textAlign: 'right', fontSize: 15, minHeight: 48 },
  multiline: { minHeight: 92, textAlignVertical: 'top' },
  strengthWrap: { marginTop: -4, marginBottom: 12 },
  strengthBars: { flexDirection: 'row-reverse', gap: 6, marginBottom: 5 },
  strengthBar: { flex: 1, height: 4, borderRadius: 4, backgroundColor: '#e2e8f0' },
  strengthText: { textAlign: 'right', fontSize: 11, fontWeight: '800' },
  terms: {
    backgroundColor: C.primarySoft,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.primaryBorder,
  },
  checkRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 10, marginVertical: 6 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#93c5fd',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  checkboxActive: { backgroundColor: C.primary, borderColor: C.primary },
  checkText: { flex: 1, color: C.ink, textAlign: 'right', lineHeight: 22, fontSize: 13.5 },
  button: {
    flexDirection: 'row-reverse',
    gap: 9,
    backgroundColor: C.primary,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    ...softShadow,
  },
  secondary: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.primary, shadowOpacity: 0, elevation: 0 },
  buttonText: { color: '#fff', fontSize: 15.5, fontWeight: '900' },
  secondaryText: { color: C.primaryDark },
  disabled: { opacity: 0.55 },
  companyInvite: {
    marginTop: 18,
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    ...shadow,
  },
  companyInviteRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, marginBottom: 8 },
  companyInviteTitle: { color: C.ink, fontWeight: '900', fontSize: 14, textAlign: 'right' },
  companyInviteSub: { color: C.muted, fontSize: 12, textAlign: 'right', marginTop: 3, lineHeight: 19 },
  switch: { alignItems: 'center', padding: 18 },
  link: { color: C.primary, fontWeight: '900' },
  forgot: { alignItems: 'flex-start', paddingVertical: 4 },
});
