export default function StatCard({ label, value, hint, accent = false }: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className={`glass-card club-stat rounded-xl p-4 ${accent ? 'highlight' : ''}`}>
      <div className="text-xs text-text-muted font-semibold">{label}</div>
      <div className={'text-2xl font-extrabold tabular-nums mt-1 ' + (accent ? 'text-amber-400' : 'text-text-primary')}>
        {value}
      </div>
      {hint && <div className="text-xs text-text-muted mt-1">{hint}</div>}
    </div>
  );
}
