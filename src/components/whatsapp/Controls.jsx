// Small controls shared by the WhatsApp settings cards.

export const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20";
export const smallBtn =
  "inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ring-1 transition disabled:opacity-50";
export const primaryBtn =
  "inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60";

// An on / off switch. title: the tooltip (on a wrapper, so it shows while the switch is disabled)
export function Switch({ checked, disabled, onChange, label, title, small = false }) {
  const size = small ? "h-5 w-9" : "h-6 w-11";
  const knob = small ? "h-4 w-4" : "h-5 w-5";
  const on = small ? "translate-x-4" : "translate-x-5";
  return (
    <span title={title} className="inline-flex">
      <button
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        aria-label={label}
        disabled={disabled}
        onClick={onChange}
        className={`relative inline-flex ${size} shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/40 disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "bg-brand-600" : "bg-gray-300"}`}
      >
        <span className={`inline-block ${knob} rounded-full bg-white shadow transition-transform ${checked ? on : "translate-x-0.5"}`} />
      </button>
    </span>
  );
}

// A card with a title, an optional subtitle and something on the right
export function Card({ title, subtitle, right, children }) {
  return (
    <section className="mt-4 rounded-2xl bg-white ring-1 ring-gray-100 shadow-sm shadow-gray-200/60">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
        </div>
        {right}
      </div>
      <div className="px-4 pb-5 pt-3 sm:px-6">{children}</div>
    </section>
  );
}

export const ErrorText = ({ children, className = "" }) =>
  children ? <p role="alert" className={`text-xs text-red-600 ${className}`}>{children}</p> : null;
