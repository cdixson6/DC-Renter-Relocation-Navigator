import type { Neighborhood } from "../engine";
import { METRO_LINE_META } from "../types";

interface MetroLinesProps {
  metro: Neighborhood["nearestMetro"];
}

export function MetroLines({ metro }: MetroLinesProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-medium text-slate-900">{metro.name}</span>
      </div>
      <div className="flex items-center gap-2 text-sm text-slate-600 tabular-nums">
        <span>{metro.miles} mi</span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span className="inline-flex items-center gap-1" aria-label={`Metro lines: ${metro.lines.join(", ")}`}>
          {metro.lines.map((code) => {
            const meta = METRO_LINE_META[code];
            const bg = meta?.color ?? "#64748B";
            const label = meta ? `${meta.name} (${code})` : code;
            return (
              <span
                key={code}
                title={label}
                aria-label={label}
                className="inline-block h-3 w-3 rounded-full shrink-0"
                style={{
                  backgroundColor: bg,
                  boxShadow: meta?.border ? `inset 0 0 0 1px ${meta.border}` : undefined,
                }}
              />
            );
          })}
        </span>
      </div>
    </div>
  );
}
