import { YOU_DECIDE_TEXT } from "../types";

export function YouDecideBox() {
  return (
    <section
      aria-label="You decide disclaimer"
      className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-slate-700"
    >
      <h3 className="text-sm font-semibold text-slate-900">You decide</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{YOU_DECIDE_TEXT}</p>
    </section>
  );
}
