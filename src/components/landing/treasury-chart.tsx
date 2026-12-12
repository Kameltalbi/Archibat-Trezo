export const FICTIONAL_BALANCE = [
  { label: "Jan", value: 18200 },
  { label: "Fév", value: 21400 },
  { label: "Mar", value: 19800 },
  { label: "Avr", value: 23600 },
  { label: "Mai", value: 26100 },
  { label: "Juin", value: 31200 },
  { label: "Juil", value: 35400 },
  { label: "Aoû", value: 28750 },
  { label: "Sep", value: 33100 },
  { label: "Oct", value: 36800 },
  { label: "Nov", value: 40100 },
  { label: "Déc", value: 42500 },
] as const;

export function formatDt(value: number) {
  return `${value.toLocaleString("fr-FR")} DT`;
}

export function chartGeometry(width: number, height: number) {
  const min = 14000;
  const max = 48000;
  const points = FICTIONAL_BALANCE.map((item, index) => {
    const x = (index / (FICTIONAL_BALANCE.length - 1)) * width;
    const y = height - ((item.value - min) / (max - min)) * height;
    return { ...item, x, y };
  });
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  const area = `${line} L${width} ${height} L0 ${height} Z`;
  return { points, line, area };
}

export function TreasuryChart({ compact = false, id = "main", className = "h-auto w-full" }: { compact?: boolean; id?: string; className?: string }) {
  const width = 640;
  const height = compact ? 150 : 230;
  const { points, line, area } = chartGeometry(width, height);
  const last = points[points.length - 1];
  const gradientId = `trezo-area-${id}`;

  return (
    <svg viewBox={`0 0 ${width} ${height + (compact ? 8 : 28)}`} className={className} role="img" aria-label="Graphique fictif de l’évolution du solde réel sur douze mois">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#149447" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#149447" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((ratio) => (
        <line key={ratio} x1="0" x2={width} y1={height * ratio} y2={height * ratio} stroke="#E4EEE7" strokeWidth="1" />
      ))}
      <path d={area} fill={`url(#${gradientId})`} />
      <path d={line} fill="none" stroke="#149447" strokeWidth={compact ? 2.5 : 3} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last.x} cy={last.y} r={compact ? 3.5 : 5} fill="#fff" stroke="#149447" strokeWidth="2" />
      {!compact && points.map((point) => (
        <text key={point.label} x={point.x} y={height + 20} textAnchor="middle" fill="#7B8B84" fontSize="11">
          {point.label}
        </text>
      ))}
    </svg>
  );
}
