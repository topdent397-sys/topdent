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
  const mapNode = useRef(null); const map = useRef(null); const marker = useRef(null); const onChangeRef = useRef(onChange); const valueRef = useRef(value); const is3DRef = useRef(false); const styleRef = useRef('streets'); const [ready, setReady] = useState(false); const [error, setError] = useState(''); const [is3D, setIs3D] = useState(false); const [mapStyle, setMapStyle] = useState('streets');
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
      const sync3DBuildings = () => { if (!map.current?.isStyleLoaded()) return; const existing = map.current.getLayer('topdent-3d-buildings'); if (is3DRef.current && !existing && map.current.getSource('composite')) { const label = (map.current.getStyle().layers || []).find((layer) => layer.type === 'symbol' && layer.layout?.['text-field'])?.id; map.current.addLayer({ id: 'topdent-3d-buildings', source: 'composite', 'source-layer': 'building', filter: ['==', 'extrude', 'true'], type: 'fill-extrusion', minzoom: 13.5, paint: { 'fill-extrusion-color': styleRef.current === 'night' ? '#334155' : '#cbd5e1', 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, ['get', 'height']], 'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, ['get', 'min_height']], 'fill-extrusion-opacity': styleRef.current === 'satellite' ? 0.55 : 0.78 } }, label); } else if (!is3DRef.current && existing) map.current.removeLayer('topdent-3d-buildings'); };
      map.current.on('load', () => setReady(true));
      map.current.on('style.load', sync3DBuildings);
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
  const styles = { streets: 'mapbox://styles/mapbox/streets-v12', satellite: 'mapbox://styles/mapbox/satellite-streets-v12', night: 'mapbox://styles/mapbox/navigation-night-v1' };
  const chooseStyle = (next) => { styleRef.current = next; setMapStyle(next); if (map.current) map.current.setStyle(styles[next]); };
  const toggle3D = () => { const next = !is3D; is3DRef.current = next; setIs3D(next); if (map.current) { map.current.easeTo({ pitch: next ? 55 : 0, bearing: next ? -18 : 0, duration: 650 }); } };
  return <div className={compact ? 'space-y-2' : 'space-y-3'}><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-black text-secondary-900">موقع انطلاق السائق</p><p className="text-xs text-secondary-500">انقر على الخريطة لتحديد نقطة التواجد بدقة</p></div><div className="flex overflow-hidden rounded-xl border border-secondary-200 bg-white text-xs font-bold shadow-sm"><button type="button" className={`px-3 py-2 ${!is3D ? 'bg-primary-600 text-white' : 'text-secondary-600'}`} onClick={() => { if (is3D) toggle3D(); }}>2D</button><button type="button" className={`px-3 py-2 ${is3D ? 'bg-primary-600 text-white' : 'text-secondary-600'}`} onClick={() => { if (!is3D) toggle3D(); }}>3D</button></div></div><div className="relative overflow-hidden rounded-2xl border border-secondary-200 bg-secondary-100"><div ref={mapNode} className={compact ? 'h-56 w-full' : 'h-72 w-full'} /><div className="absolute right-3 top-3 flex overflow-hidden rounded-xl bg-white/95 p-1 shadow-lg backdrop-blur"><button type="button" className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${mapStyle === 'streets' ? 'bg-primary-600 text-white' : 'text-secondary-700'}`} onClick={() => chooseStyle('streets')}>شوارع</button><button type="button" className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${mapStyle === 'satellite' ? 'bg-primary-600 text-white' : 'text-secondary-700'}`} onClick={() => chooseStyle('satellite')}>قمر صناعي</button><button type="button" className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${mapStyle === 'night' ? 'bg-primary-600 text-white' : 'text-secondary-700'}`} onClick={() => chooseStyle('night')}>ليلي</button></div>{!token && <div className="absolute inset-0 grid place-items-center bg-white/90 p-5 text-center text-sm font-bold text-red-700">رمز Mapbox غير متاح حالياً</div>}{error && <div className="absolute bottom-3 right-3 left-3 rounded-xl bg-white/95 p-3 text-center text-xs font-bold text-red-700 shadow-lg">{error}</div>}{!ready && token && !error && <div className="absolute inset-0 grid place-items-center bg-white/40 text-sm font-bold text-secondary-700">جاري تجهيز الخريطة…</div>}</div>{value?.lat && <p className="text-xs text-secondary-500">الإحداثيات: {Number(value.lat).toFixed(6)}، {Number(value.lng).toFixed(6)}</p>}</div>;
}
