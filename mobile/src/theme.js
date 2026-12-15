export const colors = {
  primary: '#2563eb',
  primaryDark: '#1d4ed8',
  primarySoft: '#eff6ff',
  primaryBorder: '#bfdbfe',
  accent: '#f59e0b',
  accentSoft: '#fffbeb',
  ink: '#0f172a',
  inkSoft: '#334155',
  muted: '#64748b',
  bg: '#f4f7fb',
  card: '#ffffff',
  border: '#e2e8f0',
  danger: '#dc2626',
  dangerSoft: '#fef2f2',
  success: '#059669',
  successSoft: '#ecfdf5',
  info: '#0284c7',
  infoSoft: '#f0f9ff',
};

export const shadow = {
  shadowColor: '#0f172a',
  shadowOpacity: 0.07,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
};

export const softShadow = {
  shadowColor: '#1d4ed8',
  shadowOpacity: 0.14,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 6 },
  elevation: 4,
};

export function statusPalette(status) {
  if (['approved', 'completed', 'delivered', 'verified'].includes(status)) {
    return { bg: '#ecfdf5', text: '#047857', border: '#a7f3d0' };
  }
  if (['rejected', 'cancelled', 'returned'].includes(status)) {
    return { bg: '#fef2f2', text: '#b91c1c', border: '#fecaca' };
  }
  if (['in_delivery', 'assigned_to_driver', 'arrived', 'ready_for_delivery'].includes(status)) {
    return { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' };
  }
  if (['pending', 'pending_review', 'preparing', 'new'].includes(status)) {
    return { bg: '#fffbeb', text: '#b45309', border: '#fde68a' };
  }
  return { bg: '#f1f5f9', text: '#475569', border: '#e2e8f0' };
}
