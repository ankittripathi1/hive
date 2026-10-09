// A quiet comb motif for resting surfaces, kept away from readable chat content.
// With `live`, each cell lights up under the pointer.
export function Honeycomb({ className = "", live = false }: { className?: string; live?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 144 96"
      className={`text-primary ${live ? "hive-comb-live" : ""} ${className}`}
      fill="none"
    >
      {[
        { x: 48, y: 24 },
        { x: 84, y: 24 },
        { x: 30, y: 55 },
        { x: 66, y: 55 },
        { x: 102, y: 55 },
      ].map(({ x, y }, i) => (
        <path
          key={i}
          d={`M${x} ${y - 20} l18 10 v20 l-18 10 l-18 -10 v-20 z`}
          stroke="currentColor"
          strokeWidth="1"
          fill="currentColor"
          fillOpacity={i === 3 ? 0.09 : 0.025}
          opacity={i === 3 ? 0.6 : 0.25}
        />
      ))}
    </svg>
  );
}
