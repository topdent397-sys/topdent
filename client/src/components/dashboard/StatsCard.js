export default function StatsCard({ label, value, caption, icon: Icon, tone = 'blue', onClick }) {
  const tones = {
    blue: 'bg-primary-50 text-primary-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    indigo: 'bg-indigo-50 text-indigo-600',
  };
  const iconClass = tones[tone] || tones.blue;

  const content = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-secondary-500">{label}</p>
        <p className="mt-2 truncate text-2xl font-black text-secondary-900">{value ?? '—'}</p>
        {caption && <p className="mt-1.5 text-xs text-secondary-500">{caption}</p>}
      </div>
      {Icon && (
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-xl ${iconClass}`}>
          <Icon />
        </span>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full rounded-2xl border border-secondary-100 bg-white p-5 text-right shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-lg"
      >
        {content}
      </button>
    );
  }
  return (
    <div className="rounded-2xl border border-secondary-100 bg-white p-5 shadow-card">
      {content}
    </div>
  );
}
