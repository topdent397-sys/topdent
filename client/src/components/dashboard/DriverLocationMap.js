'use client';

import { useEffect, useRef, useState } from 'react';

const DEFAULT_CENTER = [36.2765, 33.5138];
const loadMapbox = () => new Promise((resolve, reject) => {
  if (window.mapboxgl) return resolve(window.mapboxgl);
  const existing = document.querySelector('script[data-topdent-mapbox]');
  if (existing) { existing.addEventListener('load', () => resolve(window.mapboxgl)); existing.addEventListener('error', reject); return; }
  const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = 'https://api.mapbox.com/mapbox-gl-js/v3.7.0/mapbox-gl.css'; document.head.appendChild(style);
  const script = document.createElement('script'); script.src = 'https://api.mapbox.com/mapbox-gl-js/v3.7.0/mapbox-gl.js'; script.async = true; script.dataset.topdentMapbox = 'true'; script.onload = () => resolve(window.mapboxgl); script.onerror = reject; document.head.appendChild(script);
});

export default function DriverLocationMap({ token, value, onChange, compact = false }) {
  const mapNode = useRef(null); const map = useRef(null); const marker = useRef(null); const onChangeRef = useRef(onChange); const valueRef = useRef(value); const [ready, setReady] = useState(false); const [error, setError] = useState('');
  onChangeRef.current = onChange;
  valueRef.current = value;
  useEffect(() => {
    if (!token || !mapNode.current) return undefined;
    let cancelled = false;
    loadMapbox().then((mapboxgl) => {
      if (cancelled || map.current) return;
      mapboxgl.accessToken = token;
      const initial = valueRef.current?.lng && valueRef.current?.lat ? [Number(valueRef.current.lng), Number(valueRef.current.lat)] : DEFAULT_CENTER;
      map.current = new mapboxgl.Map({ container: mapNode.current, style: 'mapbox://styles/mapbox/streets-v12', center: initial, zoom: valueRef.current ? 11 : 8, attributionControl: false });
      map.current.addControl(new mapboxgl.NavigationControl({ showCompass: true }), 'top-left');
      map.current.on('load', () => setReady(true));
      map.current.on('click', (event) => onChangeRef.current({ lat: Number(event.lngLat.lat.toFixed(6)), lng: Number(event.lngLat.lng.toFixed(6)) }));
    }).catch(() => setError('تعذر تحميل خريطة Mapbox. تحقق من إعداد الرمز.'));
    return () => { cancelled = true; if (map.current) { map.current.remove(); map.current = null; } };
  }, [token]);
  useEffect(() => {
    if (!map.current || !value?.lat || !value?.lng || !window.mapboxgl) return;
    const point = [Number(value.lng), Number(value.lat)];
    if (!marker.current) marker.current = new window.mapboxgl.Marker({ color: '#2563eb' }).setLngLat(point).addTo(map.current); else marker.current.setLngLat(point);
    map.current.easeTo({ center: point, duration: 500 });
  }, [value]);
  return <div className={compact ? 'space-y-2' : 'space-y-3'}><div className="flex items-center justify-between"><div><p className="text-sm font-black text-secondary-900">موقع انطلاق السائق</p><p className="text-xs text-secondary-500">انقر على الخريطة لتحديد نقطة التواجد بدقة</p></div>{value?.lat && <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-bold text-primary-700">تم تحديد الموقع</span>}</div><div className="relative overflow-hidden rounded-2xl border border-secondary-200 bg-secondary-100"><div ref={mapNode} className={compact ? 'h-56 w-full' : 'h-72 w-full'} />{!token && <div className="absolute inset-0 grid place-items-center bg-white/90 p-5 text-center text-sm font-bold text-red-700">رمز Mapbox غير متاح حالياً</div>}{error && <div className="absolute bottom-3 right-3 left-3 rounded-xl bg-white/95 p-3 text-center text-xs font-bold text-red-700 shadow-lg">{error}</div>}{!ready && token && !error && <div className="absolute inset-0 grid place-items-center bg-white/40 text-sm font-bold text-secondary-700">جاري تجهيز الخريطة…</div>}</div>{value?.lat && <p className="text-xs text-secondary-500">الإحداثيات: {Number(value.lat).toFixed(6)}، {Number(value.lng).toFixed(6)}</p>}</div>;
}
