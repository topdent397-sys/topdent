import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors as C, shadow } from './theme';

const DEFAULT_CENTER = { lat: 33.5138, lng: 36.2765 };
let cachedMapConfig = null;

export async function fetchMapConfig(force = false) {
  if (cachedMapConfig && !force) return cachedMapConfig;
  try {
    const config = await api.get('/mobile/map-config');
    cachedMapConfig = {
      accessToken: config?.accessToken || '',
      configured: Boolean(config?.accessToken),
      defaultCenter: config?.defaultCenter || DEFAULT_CENTER,
      pricePerKm: Number(config?.pricePerKm ?? 1500),
      minCost: Number(config?.minCost ?? 0)
    };
    return cachedMapConfig;
  } catch {
    return {
      accessToken: '',
      configured: false,
      defaultCenter: DEFAULT_CENTER,
      pricePerKm: 1500,
      minCost: 0
    };
  }
}

export function formatCoords(loc) {
  if (!loc || !Number.isFinite(Number(loc.lat)) || !Number.isFinite(Number(loc.lng))) return '';
  return `${Number(loc.lat).toFixed(5)}, ${Number(loc.lng).toFixed(5)}`;
}

async function resolveAddress(lat, lng, accessToken = '') {
  if (accessToken) {
    try {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?language=ar&limit=1&access_token=${encodeURIComponent(accessToken)}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        const place = json?.features?.[0]?.place_name;
        if (place) return place;
      }
    } catch {
      // Fallback to device reverse geocoder
    }
  }
  try {
    const places = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    const first = places?.[0];
    if (first) {
      const parts = [first.street, first.district, first.city, first.region].filter(Boolean);
      if (parts.length) return parts.join('، ');
    }
  } catch {
    // Fallback to coordinates
  }
  return formatCoords({ lat, lng });
}

export async function captureCurrentLocation() {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    Alert.alert(
      'صلاحية الموقع مطلوبة',
      'اسمح لتطبيق TopDent بالوصول إلى الموقع لتسجيل موقعك بدقة.',
      [
        { text: 'إلغاء', style: 'cancel' },
        ...(!permission.canAskAgain ? [{ text: 'الإعدادات', onPress: () => Linking.openSettings().catch(() => {}) }] : [])
      ]
    );
    return null;
  }
  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High
  });
  const lat = Number(position.coords.latitude);
  const lng = Number(position.coords.longitude);
  const config = await fetchMapConfig();
  const address = await resolveAddress(lat, lng, config.accessToken);
  return { lat, lng, address };
}

function buildPickerHtml(accessToken, initialLat, initialLng) {
  const safeToken = JSON.stringify(accessToken || '');
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link href="https://api.mapbox.com/mapbox-gl-js/v3.7.0/mapbox-gl.css" rel="stylesheet" />
<script src="https://api.mapbox.com/mapbox-gl-js/v3.7.0/mapbox-gl.js"></script>
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; font-family: system-ui, -apple-system, sans-serif; }
  .center-pin {
    position: fixed; top: 50%; left: 50%; transform: translate(-50%, -100%);
    pointer-events: none; z-index: 10; display: flex; flex-direction: column; align-items: center;
  }
  .pin-head {
    width: 34px; height: 34px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg);
    background: #2563eb; border: 3px solid #ffffff; box-shadow: 0 6px 16px rgba(15,23,42,0.35);
    display: flex; align-items: center; justify-content: center;
  }
  .pin-dot { width: 10px; height: 10px; border-radius: 50%; background: #fff; transform: rotate(45deg); }
  .pin-shadow { width: 14px; height: 5px; border-radius: 50%; background: rgba(15,23,42,0.28); margin-top: 4px; }
</style>
</head>
<body>
<div id="map"></div>
<div class="center-pin"><div class="pin-head"><div class="pin-dot"></div></div><div class="pin-shadow"></div></div>
<script>
  try {
    if (mapboxgl.setRTLTextPlugin) {
      mapboxgl.setRTLTextPlugin('https://api.mapbox.com/mapbox-gl-js/plugins/mapbox-gl-rtl-text/v0.2.3/mapbox-gl-rtl-text.js', null, true);
    }
    mapboxgl.accessToken = ${safeToken};
    const map = new mapboxgl.Map({
      container: 'map',
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [${Number(initialLng)}, ${Number(initialLat)}],
      zoom: 14
    });
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-left');
    function postCenter() {
      const c = map.getCenter();
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'center', lat: c.lat, lng: c.lng }));
    }
    map.on('load', postCenter);
    map.on('moveend', postCenter);
    map.on('click', (e) => {
      map.easeTo({ center: [e.lngLat.lng, e.lngLat.lat], duration: 300 });
    });
    window.__moveTo = function(lat, lng) {
      map.flyTo({ center: [lng, lat], zoom: 15, duration: 500 });
    };
  } catch (err) {
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', message: String(err) }));
  }
</script>
</body>
</html>`;
}

function buildRouteHtml(accessToken, route, liveDriverLocation) {
  const safeToken = JSON.stringify(accessToken || '');
  const safeRoute = JSON.stringify(route || {});
  const safeDriver = JSON.stringify(liveDriverLocation || route?.driverOrigin || null);
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link href="https://api.mapbox.com/mapbox-gl-js/v3.7.0/mapbox-gl.css" rel="stylesheet" />
<script src="https://api.mapbox.com/mapbox-gl-js/v3.7.0/mapbox-gl.js"></script>
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; font-family: system-ui, -apple-system, sans-serif; }
  .marker-pickup {
    width: 30px; height: 30px; border-radius: 50%; background: #f59e0b; color: #fff;
    border: 3px solid #fff; font-weight: 800; font-size: 13px; display: flex; align-items: center; justify-content: center;
    box-shadow: 0 4px 12px rgba(0,0,0,0.28);
  }
  .marker-customer {
    width: 32px; height: 32px; border-radius: 50%; background: #10b981; color: #fff;
    border: 3px solid #fff; font-weight: 900; font-size: 14px; display: flex; align-items: center; justify-content: center;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  }
  .marker-driver-wrap { position: relative; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; }
  .marker-driver-pulse {
    position: absolute; width: 34px; height: 34px; border-radius: 50%; background: rgba(37,99,235,0.3);
    animation: pulse 1.8s infinite ease-out;
  }
  .marker-driver {
    position: relative; width: 20px; height: 20px; border-radius: 50%; background: #2563eb;
    border: 3px solid #fff; box-shadow: 0 3px 10px rgba(37,99,235,0.55);
  }
  @keyframes pulse { 0% { transform: scale(0.7); opacity: 0.9; } 100% { transform: scale(1.7); opacity: 0; } }
</style>
</head>
<body>
<div id="map"></div>
<script>
  try {
    if (mapboxgl.setRTLTextPlugin) {
      mapboxgl.setRTLTextPlugin('https://api.mapbox.com/mapbox-gl-js/plugins/mapbox-gl-rtl-text/v0.2.3/mapbox-gl-rtl-text.js', null, true);
    }
    mapboxgl.accessToken = ${safeToken};
    const route = ${safeRoute};
    const driverLoc = ${safeDriver};
    const fallbackCenter = driverLoc ? [driverLoc.lng, driverLoc.lat] : [36.2765, 33.5138];
    const map = new mapboxgl.Map({
      container: 'map',
      style: 'mapbox://styles/mapbox/streets-v12',
      center: fallbackCenter,
      zoom: 12
    });
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-left');

    let driverMarker = null;
    map.on('load', () => {
      const bounds = new mapboxgl.LngLatBounds();
      if (route.geometry && Array.isArray(route.geometry.coordinates) && route.geometry.coordinates.length >= 2) {
        map.addSource('route', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: route.geometry }
        });
        map.addLayer({
          id: 'route-casing',
          type: 'line',
          source: 'route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.9 }
        });
        map.addLayer({
          id: 'route-line',
          type: 'line',
          source: 'route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': '#2563eb', 'line-width': 5 }
        });
        route.geometry.coordinates.forEach((coord) => bounds.extend(coord));
      }

      (route.pickupStops || []).forEach((stop, idx) => {
        const el = document.createElement('div');
        el.className = 'marker-pickup';
        el.textContent = String(stop.stopNumber || idx + 1);
        const itemsHtml = (stop.items || []).map((i) => i.name + ' ×' + i.quantity).join('<br/>');
        new mapboxgl.Marker(el)
          .setLngLat([stop.lng, stop.lat])
          .setPopup(new mapboxgl.Popup({ offset: 18 }).setHTML('<div style="text-align:right;direction:rtl"><strong>استلام #' + (stop.stopNumber || idx + 1) + ': ' + (stop.companyName || '') + '</strong><br/>' + itemsHtml + '</div>'))
          .addTo(map);
        bounds.extend([stop.lng, stop.lat]);
      });

      if (route.customerDestination) {
        const cEl = document.createElement('div');
        cEl.className = 'marker-customer';
        cEl.textContent = '★';
        new mapboxgl.Marker(cEl)
          .setLngLat([route.customerDestination.lng, route.customerDestination.lat])
          .setPopup(new mapboxgl.Popup({ offset: 18 }).setHTML('<div style="text-align:right;direction:rtl"><strong>موقع الزبون</strong><br/>' + (route.customerDestination.address || '') + '</div>'))
          .addTo(map);
        bounds.extend([route.customerDestination.lng, route.customerDestination.lat]);
      }

      if (driverLoc && Number.isFinite(driverLoc.lat) && Number.isFinite(driverLoc.lng)) {
        const dWrap = document.createElement('div');
        dWrap.className = 'marker-driver-wrap';
        dWrap.innerHTML = '<div class="marker-driver-pulse"></div><div class="marker-driver"></div>';
        driverMarker = new mapboxgl.Marker(dWrap)
          .setLngLat([driverLoc.lng, driverLoc.lat])
          .setPopup(new mapboxgl.Popup({ offset: 18 }).setHTML('<div style="text-align:right;direction:rtl"><strong>نقطة تتبع السائق</strong><br/>' + (driverLoc.driverName || 'سائق TopDent') + '</div>'))
          .addTo(map);
        bounds.extend([driverLoc.lng, driverLoc.lat]);
      }

      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 400 });
      }
    });

    window.__updateDriver = function(lat, lng) {
      if (driverMarker && Number.isFinite(lat) && Number.isFinite(lng)) {
        driverMarker.setLngLat([lng, lat]);
      }
    };
  } catch (err) {
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', message: String(err) }));
  }
</script>
</body>
</html>`;
}

export function MapboxPickerModal({ visible, initialLocation, title = 'تحديد الموقع على الخريطة', onConfirm, onClose }) {
  const [config, setConfig] = useState(null);
  const [selected, setSelected] = useState(initialLocation || DEFAULT_CENTER);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const webRef = useRef(null);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    fetchMapConfig().then((cfg) => {
      if (!alive) return;
      setConfig(cfg);
      if (!initialLocation) setSelected(cfg.defaultCenter || DEFAULT_CENTER);
      else setSelected(initialLocation);
    });
    return () => { alive = false; };
  }, [visible, initialLocation]);

  const initialLat = initialLocation?.lat ?? config?.defaultCenter?.lat ?? DEFAULT_CENTER.lat;
  const initialLng = initialLocation?.lng ?? config?.defaultCenter?.lng ?? DEFAULT_CENTER.lng;
  const html = useMemo(
    () => (config?.accessToken ? buildPickerHtml(config.accessToken, initialLat, initialLng) : ''),
    [config?.accessToken, initialLat, initialLng]
  );

  const recenterGps = async () => {
    setLocating(true);
    try {
      const current = await captureCurrentLocation();
      if (current) {
        setSelected(current);
        webRef.current?.injectJavaScript(`window.__moveTo && window.__moveTo(${current.lat}, ${current.lng}); true;`);
      }
    } catch (e) {
      Alert.alert('تعذر تحديد الموقع', errorText(e));
    } finally {
      setLocating(false);
    }
  };

  const confirm = async () => {
    if (!selected || !Number.isFinite(Number(selected.lat)) || !Number.isFinite(Number(selected.lng))) return;
    setBusy(true);
    try {
      const address = await resolveAddress(Number(selected.lat), Number(selected.lng), config?.accessToken || '');
      onConfirm({ lat: Number(selected.lat), lng: Number(selected.lng), address });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={s.modalRoot}>
        <View style={s.modalHeader}>
          <Pressable accessibilityRole="button" onPress={onClose} style={s.closeBtn}>
            <Ionicons name="close" size={24} color={C.ink} />
          </Pressable>
          <Text style={s.modalTitle}>{title}</Text>
          <View style={s.closeBtn} />
        </View>

        {!config ? (
          <View style={s.centerBox}>
            <ActivityIndicator size="large" color={C.primary} />
            <Text style={s.muted}>جارٍ تحميل خريطة Mapbox…</Text>
          </View>
        ) : !config.configured ? (
          <View style={s.centerBox}>
            <Ionicons name="map-outline" size={48} color={C.primary} />
            <Text style={s.unconfiguredTitle}>خريطة Mapbox بانتظار مفتاح API</Text>
            <Text style={s.unconfiguredBody}>
              أضف المتغير MAPBOX_ACCESS_TOKEN في إعدادات السيرفر لعرض الخريطة التفاعلية. يمكنك حالياً استخدام زر مشاركة الموقع الحالي.
            </Text>
            <Pressable onPress={recenterGps} style={s.primaryBtn}>
              <Text style={s.primaryBtnText}>{locating ? 'جارٍ تحديد موقعك…' : 'استخدام موقعي الحالي (GPS)'}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={s.mapWrap}>
            <WebView
              ref={webRef}
              originWhitelist={['*']}
              source={{ html }}
              javaScriptEnabled
              domStorageEnabled
              onMessage={(event) => {
                try {
                  const msg = JSON.parse(event.nativeEvent.data);
                  if (msg.type === 'center' && Number.isFinite(msg.lat) && Number.isFinite(msg.lng)) {
                    setSelected({ lat: msg.lat, lng: msg.lng });
                  }
                } catch {}
              }}
              style={s.webview}
            />
            <Pressable accessibilityRole="button" onPress={recenterGps} style={s.gpsFab}>
              {locating ? <ActivityIndicator size="small" color={C.primary} /> : <Ionicons name="locate" size={22} color={C.primary} />}
            </Pressable>
          </View>
        )}

        <View style={s.modalFooter}>
          <Text style={s.footerHint}>حرّك الخريطة أو اضغط على النقطة المطلوبة ثم اضغط تأكيد</Text>
          <Text style={s.coordsText}>الإحداثيات: {formatCoords(selected)}</Text>
          <Pressable disabled={busy} onPress={confirm} style={[s.primaryBtn, busy && s.disabled]}>
            <Text style={s.primaryBtnText}>{busy ? 'جارٍ حفظ الموقع…' : 'تأكيد الموقع'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function MapboxRouteMap({ route, liveDriverLocation = null, height = 250 }) {
  const [config, setConfig] = useState(null);
  const webRef = useRef(null);

  useEffect(() => {
    let alive = true;
    fetchMapConfig().then((cfg) => { if (alive) setConfig(cfg); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (liveDriverLocation && Number.isFinite(liveDriverLocation.lat) && Number.isFinite(liveDriverLocation.lng)) {
      webRef.current?.injectJavaScript(`window.__updateDriver && window.__updateDriver(${Number(liveDriverLocation.lat)}, ${Number(liveDriverLocation.lng)}); true;`);
    }
  }, [liveDriverLocation]);

  const html = useMemo(
    () => (config?.accessToken && route ? buildRouteHtml(config.accessToken, route, liveDriverLocation) : ''),
    [config?.accessToken, route, liveDriverLocation]
  );

  if (!route) return null;
  if (!config) {
    return (
      <View style={[s.routeBox, { height }]}>
        <ActivityIndicator color={C.primary} />
      </View>
    );
  }
  if (!config.configured) {
    return (
      <View style={s.fallbackRouteCard}>
        <View style={s.fallbackHeader}>
          <Ionicons name="navigate-circle-outline" size={22} color={C.primary} />
          <Text style={s.fallbackTitle}>ملخص المسار ({route.totalDistanceKm} كم)</Text>
        </View>
        <Text style={s.fallbackHint}>أضف MAPBOX_ACCESS_TOKEN في متغيرات السيرفر لعرض الخريطة التفاعلية.</Text>
        {(route.pickupStops || []).map((stop) => (
          <Text key={`${stop.merchantId}-${stop.stopNumber}`} style={s.stopLine}>
            • نقطة استلام {stop.stopNumber}: {stop.companyName} ({formatCoords(stop)})
          </Text>
        ))}
        {route.customerDestination && (
          <Text style={s.stopLine}>• التسليم للزبون: {route.customerDestination.address || formatCoords(route.customerDestination)}</Text>
        )}
      </View>
    );
  }

  return (
    <View style={[s.routeBox, { height }]}>
      <WebView
        ref={webRef}
        originWhitelist={['*']}
        source={{ html }}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        style={s.webview}
      />
      <View style={s.legendBar}>
        <Text style={s.legendItem}>🔵 السائق</Text>
        <Text style={s.legendItem}>🟠 استلام ({route.pickupStops?.length || 0})</Text>
        <Text style={s.legendItem}>🟢 الزبون</Text>
      </View>
    </View>
  );
}

export function LocationPickerCard({
  title = 'موقع المنتج',
  subtitle = 'حدد الموقع بدقة عبر GPS أو من خريطة Mapbox',
  value,
  onChange
}) {
  const [mapOpen, setMapOpen] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);

  const shareCurrent = useCallback(async () => {
    setGpsBusy(true);
    try {
      const loc = await captureCurrentLocation();
      if (loc) onChange(loc);
    } catch (e) {
      Alert.alert('تعذر الحصول على الموقع', errorText(e));
    } finally {
      setGpsBusy(false);
    }
  }, [onChange]);

  return (
    <View style={s.pickerCard}>
      <View style={s.pickerHeader}>
        <Ionicons name="location" size={20} color={C.primary} />
        <Text style={s.pickerTitle}>{title}</Text>
      </View>
      <Text style={s.pickerSubtitle}>{subtitle}</Text>

      <View style={s.pickerButtons}>
        <Pressable accessibilityRole="button" disabled={gpsBusy} onPress={shareCurrent} style={[s.actionBtn, s.gpsBtn, gpsBusy && s.disabled]}>
          <Ionicons name="navigate" size={18} color="#fff" />
          <Text style={s.gpsBtnText}>{gpsBusy ? 'جارٍ التحديد…' : 'مشاركة الموقع الحالي'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setMapOpen(true)} style={[s.actionBtn, s.mapBtn]}>
          <Ionicons name="map-outline" size={18} color={C.primary} />
          <Text style={s.mapBtnText}>تحديد على الخريطة</Text>
        </Pressable>
      </View>

      {value && Number.isFinite(Number(value.lat)) && Number.isFinite(Number(value.lng)) ? (
        <View style={s.savedBox}>
          <View style={s.savedHeader}>
            <Ionicons name="checkmark-circle" size={18} color="#059669" />
            <Text style={s.savedTitle}>تم حفظ الموقع بنجاح</Text>
          </View>
          {value.address ? <Text style={s.savedAddress}>{value.address}</Text> : null}
          <Text style={s.savedCoords}>{formatCoords(value)}</Text>
        </View>
      ) : null}

      <MapboxPickerModal
        visible={mapOpen}
        initialLocation={value}
        title={title}
        onClose={() => setMapOpen(false)}
        onConfirm={(loc) => {
          setMapOpen(false);
          onChange(loc);
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  pickerCard: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 14, marginVertical: 10, ...shadow },
  pickerHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6 },
  pickerTitle: { color: C.ink, fontSize: 16, fontWeight: '800', textAlign: 'right' },
  pickerSubtitle: { color: C.muted, fontSize: 13, textAlign: 'right', marginTop: 4, marginBottom: 12, lineHeight: 20 },
  pickerButtons: { flexDirection: 'row-reverse', gap: 8 },
  actionBtn: { flex: 1, minHeight: 46, borderRadius: 12, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 10 },
  gpsBtn: { backgroundColor: C.primary },
  gpsBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  mapBtn: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: C.primary },
  mapBtnText: { color: C.primary, fontWeight: '800', fontSize: 13 },
  savedBox: { marginTop: 12, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', borderRadius: 12, padding: 11 },
  savedHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6 },
  savedTitle: { color: '#065f46', fontWeight: '800', fontSize: 13 },
  savedAddress: { color: '#064e3b', fontSize: 12, textAlign: 'right', marginTop: 4, lineHeight: 19 },
  savedCoords: { color: '#047857', fontSize: 11, textAlign: 'right', marginTop: 3 },
  modalRoot: { flex: 1, backgroundColor: C.bg },
  modalHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 14, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.border },
  closeBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  modalTitle: { color: C.ink, fontSize: 17, fontWeight: '900', textAlign: 'center', flex: 1 },
  mapWrap: { flex: 1, position: 'relative' },
  webview: { flex: 1, backgroundColor: '#e2e8f0' },
  gpsFab: { position: 'absolute', bottom: 18, right: 16, width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow, elevation: 6 },
  modalFooter: { backgroundColor: C.card, padding: 16, borderTopWidth: 1, borderTopColor: C.border },
  footerHint: { color: C.muted, fontSize: 12, textAlign: 'right', marginBottom: 4 },
  coordsText: { color: C.ink, fontSize: 13, fontWeight: '700', textAlign: 'right', marginBottom: 10 },
  primaryBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  disabled: { opacity: 0.55 },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  unconfiguredTitle: { color: C.ink, fontSize: 18, fontWeight: '900', textAlign: 'center' },
  unconfiguredBody: { color: C.muted, fontSize: 14, lineHeight: 22, textAlign: 'center' },
  muted: { color: C.muted, textAlign: 'center' },
  routeBox: { width: '100%', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: C.border, marginVertical: 10, backgroundColor: '#e2e8f0' },
  legendBar: { flexDirection: 'row-reverse', justifyContent: 'space-around', backgroundColor: '#ffffff', paddingVertical: 7, borderTopWidth: 1, borderTopColor: C.border },
  legendItem: { color: C.ink, fontSize: 11, fontWeight: '700' },
  fallbackRouteCard: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: 14, padding: 13, marginVertical: 8 },
  fallbackHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, marginBottom: 6 },
  fallbackTitle: { color: C.primaryDark, fontWeight: '900', fontSize: 14 },
  fallbackHint: { color: C.muted, fontSize: 12, textAlign: 'right', marginBottom: 6 },
  stopLine: { color: C.ink, fontSize: 12, textAlign: 'right', lineHeight: 20 }
});
