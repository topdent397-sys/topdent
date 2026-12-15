'use client';

import PermissionGate from './PermissionGate';

export default function DashboardSidebar({ items, active, onSelect, dark = false }) {
  return (
    <nav aria-label="أقسام لوحة التحكم" className="flex flex-col gap-1">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = active === item.id;
        return (
          <PermissionGate key={item.id} permission={item.permission} anyOf={item.anyOf}>
            <button
              type="button"
              onClick={() => onSelect(item.id)}
              className={`group flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-right text-sm font-bold transition-all duration-200 ${
                dark
                  ? isActive
                    ? 'bg-primary-600 text-white shadow-lg shadow-primary-600/25'
                    : 'text-secondary-300 hover:bg-white/10 hover:text-white'
                  : isActive
                    ? 'bg-primary-700 text-white'
                    : 'text-secondary-700 hover:bg-secondary-50'
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                {Icon && (
                  <Icon
                    className={`shrink-0 text-base transition-transform duration-200 group-hover:scale-110 ${
                      isActive ? 'text-white' : dark ? 'text-secondary-400 group-hover:text-primary-300' : 'text-secondary-400'
                    }`}
                  />
                )}
                <span className="truncate">{item.label}</span>
              </span>
              {Number(item.badge) > 0 && (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          </PermissionGate>
        );
      })}
    </nav>
  );
}
