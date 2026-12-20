import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import api, { errorText } from './api';
import { colors as C, shadow } from './theme';
import { formatNumber, mapboxLocationDetails } from './domain.cjs';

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
  const coordinates = { minimumFractionDigits: 6, maximumFractionDigits: 6, useGrouping: false };
  return `${formatNumber(loc.lat, coordinates)}, ${formatNumber(loc.lng, coordinates)}`;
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

async function resolveLocationDetails(lat, lng, accessToken = '') {
  if (accessToken) {
    try {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?language=ar&limit=1&access_token=${encodeURIComponent(accessToken)}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        const feature = json?.features?.[0];
        return mapboxLocationDetails(feature, lat, lng);
      }
    } catch {}
  }
  try {
    const places = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    const first = places?.[0];
    if (first) {
      const province = first.region || first.subregion || first.city || null;
      const area = first.district || first.city || first.subregion || null;
      const address = [first.name, first.street, first.streetNumber, first.district, first.city, first.subregion, first.region]
        .filter(Boolean)
        .filter((part, index, parts) => parts.indexOf(part) === index)
        .join('، ');
      return { address: address || formatCoords({ lat, lng }), province, area };
    }
  } catch {}
  return { address: formatCoords({ lat, lng }), province: null, area: null };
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
    accuracy: Location.Accuracy.BestForNavigation
  });
  const lat = Number(position.coords.latitude);
  const lng = Number(position.coords.longitude);
  const config = await fetchMapConfig();
  const details = await resolveLocationDetails(lat, lng, config.accessToken);
  return { lat, lng, ...details };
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
  .mapboxgl-ctrl-top-left { top: 68px !important; left: 10px !important; }
  .mapboxgl-ctrl-group { border-radius: 12px !important; overflow: hidden; box-shadow: 0 4px 14px rgba(15,23,42,0.18) !important; }

  /* Exact ground contact crosshair at exact 50%/50% */
  .ground-target {
    position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
    pointer-events: none; z-index: 12; display: flex; align-items: center; justify-content: center;
  }
  .ground-ring {
    width: 24px; height: 24px; border-radius: 50%;
    border: 2px solid rgba(37, 99, 235, 0.55);
    background: rgba(37, 99, 235, 0.14);
    transition: transform 0.18s ease, border-color 0.18s ease;
  }
  .ground-dot {
    position: absolute; width: 7px; height: 7px; border-radius: 50%;
    background: #1d4ed8; border: 1.5px solid #ffffff;
    box-shadow: 0 1px 4px rgba(15,23,42,0.45);
  }
  body.dragging .ground-ring {
    transform: scale(1.45);
    border-color: rgba(37, 99, 235, 0.85);
  }

  /* Precision lifted pin anchored right above ground dot */
  .pin-anchor {
    position: fixed; top: 50%; left: 50%;
    transform: translate(-50%, -100%);
    pointer-events: none; z-index: 15;
    display: flex; flex-direction: column; align-items: center;
    transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
  }
  body.dragging .pin-anchor {
    transform: translate(-50%, calc(-100% - 14px)) scale(1.06);
  }
  .pin-pill {
    background: rgba(15, 23, 42, 0.88);
    backdrop-filter: blur(8px);
    color: #ffffff;
    font-size: 11px;
    font-weight: 700;
    padding: 5px 11px;
    border-radius: 999px;
    margin-bottom: 6px;
    white-space: nowrap;
    box-shadow: 0 4px 14px rgba(15,23,42,0.28);
    border: 1px solid rgba(255,255,255,0.18);
  }
  .pin-head {
    width: 38px; height: 38px;
    border-radius: 50%;
    background: linear-gradient(145deg, #3b82f6 0%, #1d4ed8 100%);
    border: 3px solid #ffffff;
    box-shadow: 0 8px 20px rgba(29, 78, 216, 0.42);
    display: flex; align-items: center; justify-content: center;
  }
  .pin-inner {
    width: 12px; height: 12px; border-radius: 50%;
    background: #ffffff;
    box-shadow: inset 0 1px 2px rgba(15,23,42,0.2);
  }
  .pin-stem {
    width: 3px; height: 14px;
    background: linear-gradient(180deg, #1d4ed8 0%, #0f172a 100%);
    border-bottom-left-radius: 3px;
    border-bottom-right-radius: 3px;
    margin-top: -2px;
  }
</style>
</head>
<body>
<div id="map"></div>
<div class="ground-target">
  <div class="ground-ring"></div>
  <div class="ground-dot"></div>
</div>
<div class="pin-anchor">
  <div class="pin-pill" id="pinPill">الموقع المحدد</div>
  <div class="pin-head"><div class="pin-inner"></div></div>
  <div class="pin-stem"></div>
</div>
<script>
  try {
    if (mapboxgl.setRTLTextPlugin) {
      mapboxgl.setRTLTextPlugin('https://api.mapbox.com/mapbox-gl-js/plugins/mapbox-gl-rtl-text/v0.2.3/mapbox-gl-rtl-text.js', null, true);
    }
    mapboxgl.accessToken = ${safeToken};
    const STYLES = {
      streets: 'mapbox://styles/mapbox/streets-v12',
      satellite: 'mapbox://styles/mapbox/satellite-streets-v12',
      night: 'mapbox://styles/mapbox/navigation-night-v1'
    };
    let is3D = false;
    let currentStyle = 'streets';
    const pinPill = document.getElementById('pinPill');

    const map = new mapboxgl.Map({
      container: 'map',
      style: STYLES.streets,
      center: [${Number(initialLng)}, ${Number(initialLat)}],
      zoom: 16,
      pitch: 0,
      bearing: 0,
      antialias: true,
      pitchWithRotate: true,
      touchPitch: true
    });
    map.addControl(new mapboxgl.NavigationControl({ showCompass: true, visualizePitch: true }), 'top-left');

    function sync3DBuildings() {
      if (!map.isStyleLoaded()) return;
      const hasLayer = Boolean(map.getLayer('topdent-3d-buildings'));
      if (is3D) {
        if (!hasLayer && map.getSource('composite')) {
          const layers = map.getStyle().layers || [];
          const labelLayerId = layers.find((l) => l.type === 'symbol' && l.layout && l.layout['text-field'])?.id;
          map.addLayer({
            id: 'topdent-3d-buildings',
            source: 'composite',
            'source-layer': 'building',
            filter: ['==', 'extrude', 'true'],
            type: 'fill-extrusion',
            minzoom: 14,
            paint: {
              'fill-extrusion-color': currentStyle === 'night' ? '#334155' : '#cbd5e1',
              'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.5, ['get', 'height']],
              'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.5, ['get', 'min_height']],
              'fill-extrusion-opacity': currentStyle === 'satellite' ? 0.55 : 0.78
            }
          }, labelLayerId);
        }
        try {
          map.setFog({
            color: currentStyle === 'night' ? 'rgb(15, 23, 42)' : 'rgb(220, 234, 250)',
            'high-color': currentStyle === 'night' ? 'rgb(30, 41, 59)' : 'rgb(36, 92, 223)',
            'horizon-blend': 0.08
          });
        } catch {}
      } else {
        if (hasLayer) map.removeLayer('topdent-3d-buildings');
        try { map.setFog(null); } catch {}
      }
    }

    function postCenter(moving) {
      const c = map.getCenter();
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'center',
        lat: c.lat,
        lng: c.lng,
        zoom: map.getZoom(),
        moving: Boolean(moving)
      }));
    }

    map.on('style.load', () => {
      sync3DBuildings();
    });
    map.on('load', () => {
      sync3DBuildings();
      postCenter(false);
    });
    map.on('movestart', () => {
      document.body.classList.add('dragging');
      pinPill.textContent = 'أفلت لتحديد النقطة بدقة';
    });
    map.on('moveend', () => {
      document.body.classList.remove('dragging');
      pinPill.textContent = 'الموقع المحدد';
      postCenter(false);
    });
    map.on('click', (e) => {
      map.easeTo({ center: [e.lngLat.lng, e.lngLat.lat], duration: 280 });
    });

    window.__moveTo = function(lat, lng, zoom) {
      map.flyTo({ center: [lng, lat], zoom: zoom || Math.max(map.getZoom(), 17), duration: 650 });
    };
    window.__setMode = function(mode3d) {
      is3D = Boolean(mode3d);
      sync3DBuildings();
      map.easeTo({
        pitch: is3D ? 60 : 0,
        bearing: is3D ? -18 : 0,
        zoom: is3D ? Math.max(map.getZoom(), 16.5) : map.getZoom(),
        duration: 550
      });
    };
    window.__setStyle = function(styleKey) {
      if (!STYLES[styleKey] || styleKey === currentStyle) return;
      currentStyle = styleKey;
      map.setStyle(STYLES[styleKey]);
    };
  } catch (err) {
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', message: String(err) }));
  }
</script>
</body>
</html>`;
}

function buildRouteHtml(accessToken, route, liveDriverLocation, navigationMode = false) {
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
    width: 30px; height: 30px; border-radius: 50%; background: linear-gradient(145deg, #fbbf24, #d97706); color: #fff;
    border: 3px solid #fff; font-weight: 900; font-size: 13px; display: flex; align-items: center; justify-content: center;
    box-shadow: 0 5px 14px rgba(0,0,0,0.3);
  }
  .marker-customer {
    width: 34px; height: 34px; border-radius: 50%; background: linear-gradient(145deg, #34d399, #059669); color: #fff;
    border: 3px solid #fff; font-weight: 900; font-size: 15px; display: flex; align-items: center; justify-content: center;
    box-shadow: 0 5px 14px rgba(5,150,105,0.42);
  }
  .marker-driver-wrap { position: relative; width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; }
  .marker-driver-pulse {
    position: absolute; width: 38px; height: 38px; border-radius: 50%; background: rgba(37,99,235,0.32);
    animation: pulse 1.8s infinite ease-out;
  }
  .marker-driver {
    position: relative; width: 22px; height: 22px; border-radius: 50%; background: linear-gradient(145deg, ${navigationMode ? '#f87171' : '#3b82f6'}, ${navigationMode ? '#dc2626' : '#1d4ed8'});
    border: 3px solid #fff; box-shadow: 0 3px 12px ${navigationMode ? 'rgba(220,38,38,0.65)' : 'rgba(37,99,235,0.6)'};
  }
  @keyframes pulse { 0% { transform: scale(0.7); opacity: 0.9; } 100% { transform: scale(1.75); opacity: 0; } }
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
    const STYLES = {
      streets: 'mapbox://styles/mapbox/streets-v12',
      satellite: 'mapbox://styles/mapbox/satellite-streets-v12'
    };
    const route = ${safeRoute};
    let driverLoc = ${safeDriver};
    let is3D = false;
    let currentStyle = 'streets';
    let driverMarker = null;
    const navigationMode = ${Boolean(navigationMode)};
    const fallbackCenter = driverLoc ? [driverLoc.lng, driverLoc.lat] : [36.2765, 33.5138];

    const map = new mapboxgl.Map({
      container: 'map',
      style: STYLES.streets,
      center: fallbackCenter,
      zoom: 13,
      pitch: 0,
      antialias: true,
      pitchWithRotate: true,
      touchPitch: true
    });
    map.addControl(new mapboxgl.NavigationControl({ showCompass: true, visualizePitch: true }), 'top-left');

    function sync3DBuildings() {
      if (!map.isStyleLoaded()) return;
      const hasLayer = Boolean(map.getLayer('topdent-3d-buildings'));
      if (is3D) {
        if (!hasLayer && map.getSource('composite')) {
          const layers = map.getStyle().layers || [];
          const labelLayerId = layers.find((l) => l.type === 'symbol' && l.layout && l.layout['text-field'])?.id;
          map.addLayer({
            id: 'topdent-3d-buildings',
            source: 'composite',
            'source-layer': 'building',
            filter: ['==', 'extrude', 'true'],
            type: 'fill-extrusion',
            minzoom: 13.5,
            paint: {
              'fill-extrusion-color': '#cbd5e1',
              'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, ['get', 'height']],
              'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, ['get', 'min_height']],
              'fill-extrusion-opacity': currentStyle === 'satellite' ? 0.52 : 0.72
            }
          }, labelLayerId);
        }
      } else if (hasLayer) {
        map.removeLayer('topdent-3d-buildings');
      }
    }

    function addRouteLayers() {
      if (route.geometry && Array.isArray(route.geometry.coordinates) && route.geometry.coordinates.length >= 2) {
        if (!map.getSource('route')) {
          map.addSource('route', {
            type: 'geojson',
            data: { type: 'Feature', properties: {}, geometry: route.geometry }
          });
        }
        if (!map.getLayer('route-casing')) {
          map.addLayer({
            id: 'route-casing',
            type: 'line',
            source: 'route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.92 }
          });
        }
        if (!map.getLayer('route-line')) {
          map.addLayer({
            id: 'route-line',
            type: 'line',
            source: 'route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#2563eb', 'line-width': 5.5 }
          });
        }
      }
    }

    function trimRouteToDriver(lat, lng) {
      if (!navigationMode || !route.geometry || !Array.isArray(route.geometry.coordinates) || !map.getSource('route')) return;
      const coords = route.geometry.coordinates;
      let nearest = 0;
      let nearestDistance = Infinity;
      coords.forEach((coord, index) => {
        const dx = Number(coord[0]) - Number(lng);
        const dy = Number(coord[1]) - Number(lat);
        const distance = dx * dx + dy * dy;
        if (distance < nearestDistance) { nearestDistance = distance; nearest = index; }
      });
      const remaining = coords.slice(Math.max(0, nearest), coords.length);
      if (remaining.length >= 2) map.getSource('route').setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: remaining } });
      map.easeTo({ center: [Number(lng), Number(lat)], duration: 700, essential: true });
    }

    map.on('style.load', () => {
      sync3DBuildings();
      addRouteLayers();
    });

    map.on('load', () => {
      const bounds = new mapboxgl.LngLatBounds();
      sync3DBuildings();
      addRouteLayers();
      if (route.geometry && Array.isArray(route.geometry.coordinates)) {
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
        map.fitBounds(bounds, { padding: 48, maxZoom: 15.5, duration: 400 });
      }
    });

    window.__updateDriver = function(lat, lng, heading) {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const start = driverMarker ? driverMarker.getLngLat() : { lng, lat };
      const target = { lng, lat };
      driverLoc = { ...(driverLoc || {}), lat, lng, heading: heading ?? driverLoc?.heading };
      trimRouteToDriver(lat, lng);
      if (!driverMarker) return;
      const started = performance.now();
      const duration = 900;
      function animate(now) {
        const progress = Math.min(1, (now - started) / duration);
        const eased = progress * (2 - progress);
        driverMarker.setLngLat([
          start.lng + (target.lng - start.lng) * eased,
          start.lat + (target.lat - start.lat) * eased
        ]);
        if (progress < 1) window.requestAnimationFrame(animate);
      }
      window.requestAnimationFrame(animate);
    };
    window.__followDriver = function() {
      if (driverLoc && Number.isFinite(driverLoc.lat) && Number.isFinite(driverLoc.lng)) map.easeTo({ center: [driverLoc.lng, driverLoc.lat], zoom: Math.max(map.getZoom(), 16.2), duration: 650, essential: true });
    };
    window.__setMode = function(mode3d) {
      is3D = Boolean(mode3d);
      sync3DBuildings();
      map.easeTo({ pitch: is3D ? 58 : 0, bearing: is3D ? -15 : 0, duration: 500 });
    };
    window.__setStyle = function(styleKey) {
      if (!STYLES[styleKey] || styleKey === currentStyle) return;
      currentStyle = styleKey;
      map.setStyle(STYLES[styleKey]);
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
  const [zoom, setZoom] = useState(16);
  const [liveAddress, setLiveAddress] = useState(initialLocation?.address || '');
  const [is3D, setIs3D] = useState(false);
  const [mapStyle, setMapStyle] = useState('streets');
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const webRef = useRef(null);
  const geocodeTimer = useRef(null);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setIs3D(false);
    setMapStyle('streets');
    setSearchText('');
    setSearchResults([]);
    fetchMapConfig().then((cfg) => {
      if (!alive) return;
      setConfig(cfg);
      const start = initialLocation || cfg.defaultCenter || DEFAULT_CENTER;
      setSelected(start);
      setLiveAddress(initialLocation?.address || '');
    });
    return () => { alive = false; };
  }, [visible, initialLocation]);

  useEffect(() => {
    if (!visible || !config?.accessToken || !Number.isFinite(Number(selected?.lat)) || !Number.isFinite(Number(selected?.lng))) return;
    if (geocodeTimer.current) clearTimeout(geocodeTimer.current);
    geocodeTimer.current = setTimeout(async () => {
      const addr = await resolveAddress(Number(selected.lat), Number(selected.lng), config.accessToken);
      setLiveAddress(addr);
    }, 450);
    return () => { if (geocodeTimer.current) clearTimeout(geocodeTimer.current); };
  }, [visible, config?.accessToken, selected?.lat, selected?.lng]);

  const initialLat = initialLocation?.lat ?? config?.defaultCenter?.lat ?? DEFAULT_CENTER.lat;
  const initialLng = initialLocation?.lng ?? config?.defaultCenter?.lng ?? DEFAULT_CENTER.lng;
  const html = useMemo(
    () => (config?.accessToken ? buildPickerHtml(config.accessToken, initialLat, initialLng) : ''),
    [config?.accessToken, initialLat, initialLng]
  );

  const toggle3D = () => {
    const next = !is3D;
    setIs3D(next);
    webRef.current?.injectJavaScript(`window.__setMode && window.__setMode(${next}); true;`);
  };

  const cycleStyle = () => {
    const order = ['streets', 'satellite', 'night'];
    const next = order[(order.indexOf(mapStyle) + 1) % order.length];
    setMapStyle(next);
    webRef.current?.injectJavaScript(`window.__setStyle && window.__setStyle(${JSON.stringify(next)}); true;`);
  };

  const runSearch = async (query) => {
    setSearchText(query);
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2 || !config?.accessToken) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const prox = `${Number(selected.lng || DEFAULT_CENTER.lng)},${Number(selected.lat || DEFAULT_CENTER.lat)}`;
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(trimmed)}.json?language=ar&proximity=${prox}&limit=5&access_token=${encodeURIComponent(config.accessToken)}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        setSearchResults((json.features || []).map((f) => ({
          id: f.id,
          name: f.place_name,
          lng: f.center[0],
          lat: f.center[1]
        })));
      }
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const pickSearchResult = (item) => {
    setSearchResults([]);
    setSearchText(item.name);
    setSelected({ lat: item.lat, lng: item.lng, address: item.name });
    setLiveAddress(item.name);
    webRef.current?.injectJavaScript(`window.__moveTo && window.__moveTo(${item.lat}, ${item.lng}, 17); true;`);
  };

  const recenterGps = async () => {
    setLocating(true);
    try {
      const current = await captureCurrentLocation();
      if (current) {
        setSelected(current);
        setLiveAddress(current.address || '');
        webRef.current?.injectJavaScript(`window.__moveTo && window.__moveTo(${current.lat}, ${current.lng}, 17.5); true;`);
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
      const details = await resolveLocationDetails(Number(selected.lat), Number(selected.lng), config?.accessToken || '');
      onConfirm({ lat: Number(selected.lat), lng: Number(selected.lng), address: details.address || liveAddress || formatCoords(selected), province: details.province || selected.province || null, area: details.area || selected.area || null });
    } finally {
      setBusy(false);
    }
  };

  const styleLabels = { streets: 'شوارع', satellite: 'قمر صناعي', night: 'ليلي' };
  const highPrecision = zoom >= 15.5;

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
                    if (Number.isFinite(msg.zoom)) setZoom(msg.zoom);
                  }
                } catch {}
              }}
              style={s.webview}
            />

            {/* Floating Search Bar */}
            <View style={s.searchOverlay}>
              <View style={s.searchBar}>
                <Ionicons name="search" size={18} color={C.muted} />
                <TextInput
                  value={searchText}
                  onChangeText={runSearch}
                  placeholder="ابحث عن شارع، حي، أو معلم…"
                  placeholderTextColor={C.muted}
                  style={s.searchInput}
                />
                {searching ? <ActivityIndicator size="small" color={C.primary} /> : searchText.length > 0 ? (
                  <Pressable onPress={() => { setSearchText(''); setSearchResults([]); }} hitSlop={8}>
                    <Ionicons name="close-circle" size={18} color={C.muted} />
                  </Pressable>
                ) : null}
              </View>
              {searchResults.length > 0 && (
                <ScrollView style={s.searchDropdown} keyboardShouldPersistTaps="handled">
                  {searchResults.map((item) => (
                    <Pressable key={item.id} onPress={() => pickSearchResult(item)} style={s.searchItem}>
                      <Ionicons name="location-outline" size={16} color={C.primary} />
                      <Text numberOfLines={2} style={s.searchItemText}>{item.name}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>

            {/* Right-side Floating Controls: 3D/2D, Style, GPS (never overlapping Mapbox watermark) */}
            <View style={s.fabColumn}>
              <Pressable accessibilityRole="button" onPress={toggle3D} style={[s.fabPill, is3D && s.fabPillActive]}>
                <Text style={[s.fabPillText, is3D && s.fabPillTextActive]}>{is3D ? '3D' : '2D'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={cycleStyle} style={s.fabPill}>
                <Ionicons name={mapStyle === 'satellite' ? 'earth' : mapStyle === 'night' ? 'moon' : 'layers-outline'} size={16} color={C.ink} />
                <Text style={s.fabSubText}>{styleLabels[mapStyle]}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={recenterGps} style={s.gpsFab}>
                {locating ? <ActivityIndicator size="small" color={C.primary} /> : <Ionicons name="locate" size={22} color={C.primary} />}
              </Pressable>
            </View>
          </View>
        )}

        <View style={s.modalFooter}>
          <View style={s.precisionRow}>
            <View style={[s.precisionBadge, highPrecision ? s.precisionHigh : s.precisionMed]}>
              <Ionicons name={highPrecision ? 'checkmark-circle' : 'scan-outline'} size={14} color={highPrecision ? '#059669' : '#d97706'} />
              <Text style={[s.precisionText, highPrecision ? s.precisionHighText : s.precisionMedText]}>
                {highPrecision ? 'دقة عالية جداً' : 'قرّب الخريطة لدقة أعلى'}
              </Text>
            </View>
            <Text style={s.footerHint}>اسحب الخريطة لوضع النقطة الزرقاء بدقة</Text>
          </View>
          {liveAddress ? <Text numberOfLines={2} style={s.addressLine}>{liveAddress}</Text> : null}
          <Text style={s.coordsText}>الإحداثيات: {formatCoords(selected)}</Text>
          <Pressable disabled={busy} onPress={confirm} style={[s.primaryBtn, busy && s.disabled]}>
            <Text style={s.primaryBtnText}>{busy ? 'جارٍ حفظ الموقع…' : 'تأكيد الموقع'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function MapboxRouteMap({ route, liveDriverLocation = null, height = 260, navigationMode = false }) {
  const [config, setConfig] = useState(null);
  const [is3D, setIs3D] = useState(false);
  const [satellite, setSatellite] = useState(false);
  const webRef = useRef(null);

  useEffect(() => {
    let alive = true;
    fetchMapConfig().then((cfg) => { if (alive) setConfig(cfg); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (liveDriverLocation && Number.isFinite(liveDriverLocation.lat) && Number.isFinite(liveDriverLocation.lng)) {
      webRef.current?.injectJavaScript(`window.__updateDriver && window.__updateDriver(${Number(liveDriverLocation.lat)}, ${Number(liveDriverLocation.lng)}, ${Number.isFinite(Number(liveDriverLocation.heading)) ? Number(liveDriverLocation.heading) : 'null'}); true;`);
    }
  }, [liveDriverLocation]);

  const html = useMemo(
    () => (config?.accessToken && route ? buildRouteHtml(config.accessToken, route, liveDriverLocation, navigationMode) : ''),
    [config?.accessToken, route, liveDriverLocation, navigationMode]
  );

  const toggle3D = () => {
    const next = !is3D;
    setIs3D(next);
    webRef.current?.injectJavaScript(`window.__setMode && window.__setMode(${next}); true;`);
  };

  const toggleSatellite = () => {
    const next = !satellite;
    setSatellite(next);
    webRef.current?.injectJavaScript(`window.__setStyle && window.__setStyle(${JSON.stringify(next ? 'satellite' : 'streets')}); true;`);
  };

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
          <Text style={s.fallbackTitle}>ملخص المسار ({formatNumber(route.totalDistanceKm, { maximumFractionDigits: 1 })} كم)</Text>
        </View>
        <Text style={s.fallbackHint}>أضف MAPBOX_ACCESS_TOKEN في متغيرات السيرفر لعرض الخريطة التفاعلية.</Text>
        {(route.pickupStops || []).map((stop) => (
          <Text key={`${stop.merchantId}-${stop.stopNumber}`} style={s.stopLine}>
            • نقطة استلام {formatNumber(stop.stopNumber)}: {stop.companyName} ({formatCoords(stop)})
          </Text>
        ))}
        {route.customerDestination && (
          <Text style={s.stopLine}>• التسليم للزبون: {route.customerDestination.address || formatCoords(route.customerDestination)}</Text>
        )}
      </View>
    );
  }

  return (
      <View style={[s.routeBox, height ? { height } : null, navigationMode && s.navigationRouteBox]}>
      <WebView
        ref={webRef}
        originWhitelist={['*']}
        source={{ html }}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        style={s.webview}
      />
      <View style={s.routeControls}>
        <Pressable onPress={toggle3D} style={[s.miniPill, is3D && s.fabPillActive]}>
          <Text style={[s.miniPillText, is3D && s.fabPillTextActive]}>{is3D ? '3D' : '2D'}</Text>
        </Pressable>
        <Pressable onPress={toggleSatellite} style={[s.miniPill, satellite && s.fabPillActive]}>
          <Text style={[s.miniPillText, satellite && s.fabPillTextActive]}>{satellite ? 'قمر صناعي' : 'شوارع'}</Text>
        </Pressable>
        {navigationMode ? <Pressable onPress={() => webRef.current?.injectJavaScript('window.__followDriver && window.__followDriver(); true;')} style={s.locationPill}><Ionicons name="locate" size={16} color="#dc2626" /><Text style={s.miniPillText}>موقعي</Text></Pressable> : null}
      </View>
      {!navigationMode ? <View style={s.legendBar}>
        <Text style={s.legendItem}>🔵 السائق</Text>
        <Text style={s.legendItem}>🟠 استلام ({route.pickupStops?.length || 0})</Text>
        <Text style={s.legendItem}>🟢 الزبون</Text>
      </View> : null}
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
  const [mapInitialLocation, setMapInitialLocation] = useState(null);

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

  const openMapFromCurrentLocation = useCallback(async () => {
    setGpsBusy(true);
    try {
      const loc = await captureCurrentLocation();
      if (loc) {
        setMapInitialLocation(loc);
        setMapOpen(true);
      }
    } catch (e) {
      Alert.alert('تعذر فتح الخريطة', errorText(e));
    } finally {
      setGpsBusy(false);
    }
  }, []);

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
        <Pressable accessibilityRole="button" disabled={gpsBusy} onPress={openMapFromCurrentLocation} style={[s.actionBtn, s.mapBtn, gpsBusy && s.disabled]}>
          <Ionicons name="map-outline" size={18} color={C.primary} />
          <Text style={s.mapBtnText}>{gpsBusy ? 'جارٍ تشغيل الموقع…' : 'تحديد على الخريطة'}</Text>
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
        initialLocation={mapInitialLocation || value}
        title={title}
        onClose={() => setMapOpen(false)}
        onConfirm={(loc) => {
          setMapOpen(false);
          setMapInitialLocation(null);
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
  searchOverlay: { position: 'absolute', top: 12, left: 12, right: 12, zIndex: 20 },
  searchBar: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: '#ffffff', borderRadius: 14, paddingHorizontal: 12, minHeight: 46, borderWidth: 1, borderColor: C.border, ...shadow, elevation: 6 },
  searchInput: { flex: 1, color: C.ink, fontSize: 14, textAlign: 'right', paddingVertical: 8 },
  searchDropdown: { maxHeight: 190, backgroundColor: '#ffffff', borderRadius: 14, marginTop: 6, borderWidth: 1, borderColor: C.border, ...shadow, elevation: 8 },
  searchItem: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  searchItemText: { flex: 1, color: C.ink, fontSize: 13, textAlign: 'right', lineHeight: 19 },
  fabColumn: { position: 'absolute', bottom: 42, right: 12, gap: 9, alignItems: 'center', zIndex: 18 },
  fabPill: { minWidth: 54, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 14, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.border, ...shadow, elevation: 6 },
  fabPillActive: { backgroundColor: C.primary, borderColor: C.primaryDark },
  fabPillText: { color: C.ink, fontWeight: '900', fontSize: 13 },
  fabPillTextActive: { color: '#ffffff' },
  fabSubText: { color: C.ink, fontWeight: '700', fontSize: 10, marginTop: 2 },
  gpsFab: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.border, ...shadow, elevation: 6 },
  modalFooter: { backgroundColor: C.card, padding: 16, borderTopWidth: 1, borderTopColor: C.border },
  precisionRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 8 },
  precisionBadge: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  precisionHigh: { backgroundColor: '#ecfdf5' },
  precisionMed: { backgroundColor: '#fffbeb' },
  precisionText: { fontSize: 11, fontWeight: '800' },
  precisionHighText: { color: '#059669' },
  precisionMedText: { color: '#b45309' },
  footerHint: { color: C.muted, fontSize: 11, textAlign: 'right', flexShrink: 1 },
  addressLine: { color: C.ink, fontSize: 14, fontWeight: '800', textAlign: 'right', marginBottom: 4, lineHeight: 20 },
  coordsText: { color: C.muted, fontSize: 12, fontWeight: '700', textAlign: 'right', marginBottom: 10 },
  primaryBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  disabled: { opacity: 0.55 },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  unconfiguredTitle: { color: C.ink, fontSize: 18, fontWeight: '900', textAlign: 'center' },
  unconfiguredBody: { color: C.muted, fontSize: 14, lineHeight: 22, textAlign: 'center' },
  muted: { color: C.muted, textAlign: 'center' },
  routeBox: { width: '100%', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: C.border, marginVertical: 10, backgroundColor: '#e2e8f0', position: 'relative' },
  navigationRouteBox: { flex: 1, marginVertical: 0, borderWidth: 0, borderRadius: 0 },
  routeControls: { position: 'absolute', top: 10, right: 10, flexDirection: 'row-reverse', gap: 6, zIndex: 15 },
  miniPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.95)', borderWidth: 1, borderColor: C.border, ...shadow, elevation: 4 },
  locationPill: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.95)', borderWidth: 1, borderColor: '#fecaca', ...shadow, elevation: 4 },
  miniPillText: { color: C.ink, fontSize: 11, fontWeight: '900' },
  legendBar: { flexDirection: 'row-reverse', justifyContent: 'space-around', backgroundColor: '#ffffff', paddingVertical: 7, borderTopWidth: 1, borderTopColor: C.border },
  legendItem: { color: C.ink, fontSize: 11, fontWeight: '700' },
  fallbackRouteCard: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', borderRadius: 14, padding: 13, marginVertical: 8 },
  fallbackHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, marginBottom: 6 },
  fallbackTitle: { color: C.primaryDark, fontWeight: '900', fontSize: 14 },
  fallbackHint: { color: C.muted, fontSize: 12, textAlign: 'right', marginBottom: 6 },
  stopLine: { color: C.ink, fontSize: 12, textAlign: 'right', lineHeight: 20 }
});
