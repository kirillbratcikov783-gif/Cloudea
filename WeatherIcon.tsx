import { precipOf, type Condition } from "../lib/types";

const CLOUD =
  "M13.5 33.5a8 8 0 0 1-.4-16 11.3 11.3 0 0 1 21.6-2.1 9.2 9.2 0 0 1-.6 18.1Z";

const Sun = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g stroke="var(--icon-sun)" strokeWidth={2.6} strokeLinecap="round">
    <circle cx={x} cy={y} r={r} fill="var(--icon-sun)" stroke="none" />
    {Array.from({ length: 8 }, (_, i) => {
      const angle = (i * Math.PI) / 4;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      return (
        <line
          key={i}
          x1={x + c * (r + 3.6)}
          y1={y + s * (r + 3.6)}
          x2={x + c * (r + 6.6)}
          y2={y + s * (r + 6.6)}
        />
      );
    })}
  </g>
);

const Moon = ({ x, y, scale }: { x: number; y: number; scale: number }) => (
  <path
    transform={`translate(${x} ${y}) scale(${scale})`}
    d="M4.5-12.6A13 13 0 1 0 12.6 5 10.6 10.6 0 0 1 4.5-12.6Z"
    fill="var(--icon-moon)"
  />
);

const Drop = ({ x, y, long }: { x: number; y: number; long: boolean }) => (
  <line
    x1={x + (long ? 2 : 1)}
    y1={y}
    x2={x - (long ? 1.6 : 0.6)}
    y2={y + (long ? 9 : 5)}
    stroke="var(--icon-drop)"
    strokeWidth={3}
    strokeLinecap="round"
  />
);

const Flake = ({ x, y }: { x: number; y: number }) => (
  <g stroke="var(--icon-snow)" strokeWidth={1.9} strokeLinecap="round">
    {[0, 60, 120].map((angle) => (
      <line key={angle} x1={x} y1={y - 3.9} x2={x} y2={y + 3.9} transform={`rotate(${angle} ${x} ${y})`} />
    ))}
  </g>
);

const SLOTS: Record<number, number[]> = { 1: [24], 2: [17, 30], 3: [12, 24, 36] };

/** Число капель или снежинок под облаком соответствует силе осадков. */
export function WeatherIcon({
  condition,
  night = false,
  size = 36,
  className,
}: {
  condition: Condition;
  night?: boolean;
  size?: number;
  className?: string;
}) {
  const precip = precipOf(condition);
  const wet = precip.kind !== "none" || precip.thunder;
  const heavy = precip.level === 3 || precip.thunder;
  const slots = SLOTS[precip.level] ?? [];

  let sky = null;
  if (condition === "clear") {
    sky = night ? <Moon x={24} y={24} scale={1.15} /> : <Sun x={24} y={24} r={8.5} />;
  } else if (condition === "partly-cloudy" || condition === "cloudy") {
    const small = condition === "partly-cloudy";
    sky = (
      <>
        {night ? <Moon x={32} y={15} scale={0.75} /> : <Sun x={32} y={16} r={small ? 7.5 : 6} />}
        <path
          d={CLOUD}
          fill="var(--icon-cloud)"
          transform={small ? "translate(2 14) scale(.78)" : "translate(-2 5)"}
        />
      </>
    );
  } else if (condition === "fog") {
    sky = (
      <g stroke="var(--icon-cloud)" strokeWidth={3.4} strokeLinecap="round">
        <path d="M12 14h22M7 22h30M13 30h28M9 38h22" />
      </g>
    );
  } else {
    sky = (
      <>
        {condition === "overcast" && (
          <path d={CLOUD} fill="var(--icon-cloud-dark)" transform="translate(16 2) scale(.72)" />
        )}
        <path
          d={CLOUD}
          fill={heavy ? "var(--icon-cloud-dark)" : "var(--icon-cloud)"}
          transform={wet ? "translate(0 -4)" : "translate(0 6)"}
        />
      </>
    );
  }

  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className={className}>
      {sky}
      {slots.map((x, i) => {
        if (precip.thunder && x === 24) return null;
        const snow = precip.kind === "snow" || (precip.kind === "sleet" && i % 2 === 1);
        if (snow) return <Flake key={x} x={x} y={39 + (i % 2) * 2} />;
        if (precip.kind === "hail")
          return <circle key={x} cx={x} cy={39 + (i % 2) * 2} r={2.8} fill="var(--icon-snow)" />;
        return <Drop key={x} x={x} y={34.5} long={precip.level === 3} />;
      })}
      {precip.thunder && (
        <path d="M26 25.5 18.5 37h5l-2.2 9L30 34h-5.2l3.4-8.500Z" fill="var(--icon-bolt)" />
      )}
    </svg>
  );
}
