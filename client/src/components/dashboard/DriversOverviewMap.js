'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

const DEFAULT_CENTER = [36.2765, 33.5138];

const loadMapbox = () =>
  new Promise((resolve, reject) => {
    if (window.mapboxgl) return resolve(window.mapboxgl);
    const existing = document.querySelector('script[data-topdent-mapbox]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.mapboxgl));
      existing.addEventListener('error', reject);
      return;
    }
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = 'https://api.mapbox.com/mapbox-gl-js/v3.7.0/mapbox-gl.css';
    document.head.appendChild(style);
    const script = document.createElement('script');
    script.src = 'https://api.mapbox.com/mapbox-gl-js/v3.7.0/mapbox-gl.js';
    script.async = true;
    script.dataset.topdentMapbox = 'true';
    script.onload = () => resolve(window.mapboxgl);
    script.onerror = reject;
    document.head.appendChild(script);
  });

export default function DriversOverviewMap({ token, drivers = [], onSelectDriver }) {
  const mapNode = useRef(null);
  const map = useRef(null);
  const markersRef = useRef([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  const locatedDrivers = useMemo(
    () =>
      drivers.filter((d) => {
        const loc = d.vehicle_info?.current_location;
        return loc && Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lng));
      }),
    [drivers]
  );

  useEffect(() => {
    if (!token || !mapNode.current) return undefined;
    let cancelled = false;
    loadMapbox()
      .then((mapboxgl) => {
        if (cancelled || map.current) return;
        mapboxgl.accessToken = token;
        map.current = new mapboxgl.Map({
          container: mapNode.current,
          style: 'mapbox://styles/mapbox/streets-v12',
          center: DEFAULT_CENTER,
          zoom: 7.5,
          attributionControl: false,
        });
        map.current.addControl(new mapboxgl.NavigationControl({ showCompass: true }), 'top-left');
        map.current.on('load', () => setReady(true));
      })
      .catch(() => setError('تعذر تحميل خريطة السائقين.'));
    return () => {
      cancelled = true;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  }, [token]);

  useEffect(() => {
    if (!ready || !map.current || !window.mapboxgl) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (!locatedDrivers.length) return;

    const bounds = new window.mapboxgl.LngLatBounds();
    locatedDrivers.forEach((driver) => {
      const loc = driver.vehicle_info.current_location;
      const point = [Number(loc.lng), Number(loc.lat)];
      bounds.extend(point);

      const available = Boolean(driver.is_active && driver.is_available);
      const name = driver.user?.full_name || 'سائق';
      const phone = driver.user?.phone || '';
      const popupHtml = `<div dir="rtl" style="font-family:sans-serif;padding:4px 2px;min-width:140px;">
        <div style="font-weight:800;font-size:13px;color:#0f172a;">${name}</div>
        <div style="font-size:11px;margin-top:3px;color:${available ? '#059669' : '#d97706'};font-weight:700;">
          ${available ? '● متاح لاستقبال الطلبات' : '● في استراحة / غير متاح'}
        </div>
        ${phone ? `<div style="font-size:11px;color:#475569;margin-top:3px;">${phone}</div>` : ''}
      </div>`;

      const popup = new window.mapboxgl.Popup({ offset: 22 }).setHTML(popupHtml);
      const marker = new window.mapboxgl.Marker({ color: available ? '#10b981' : '#f59e0b' })
        .setLngLat(point)
        .setPopup(popup)
        .addTo(map.current);

      if (onSelectDriver) {
        marker.getElement().style.cursor = 'pointer';
        marker.getElement().addEventListener('dblclick', () => onSelectDriver(driver));
      }
      markersRef.current.push(marker);
    });

    if (locatedDrivers.length === 1) {
      const only = locatedDrivers[0].vehicle_info.current_location;
      map.current.easeTo({ center: [Number(only.lng), Number(only.lat)], zoom: 12, duration: 500 });
    } else {
      map.current.fitBounds(bounds, { padding: 55, maxZoom: 13, duration: 500 });
    }
  }, [ready, locatedDrivers, onSelectDriver]);

  return (
    <section className="rounded-3xl border border-secondary-100 bg-white p-6 shadow-card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-secondary-900">خريطة التشغيل الموحدة للسائقين</h3>
          <p className="mt-0.5 text-xs text-secondary-500">
            يعرض هذا المشهد مواقع جميع السائقين ({locatedDrivers.length} من أصل {drivers.length} سائق لديهم موقع محدد).
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            متاح
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-700">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            في استراحة / غير متاح
          </span>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-secondary-200 bg-secondary-100">
        <div ref={mapNode} className="h-80 w-full" />
        {!token && (
          <div className="absolute inset-0 grid place-items-center bg-white/90 p-5 text-center text-sm font-bold text-red-700">
            رمز Mapbox غير مضبوط حالياً
          </div>
        )}
        {error && (
          <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-white/95 p-3 text-center text-xs font-bold text-red-700 shadow-lg">
            {error}
          </div>
        )}
        {!ready && token && !error && (
          <div className="absolute inset-0 grid place-items-center bg-white/40 text-sm font-bold text-secondary-700">
            جارٍ تحميل خريطة السائقين…
          </div>
        )}
      </div>
    </section>
  );
}
