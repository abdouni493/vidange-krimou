// Shared "drill-down" building blocks used by the Reports and Analytics pages:
// clickable KPI tiles, cards that open a calculation modal, the modal itself,
// detailed figure tables, boxed formulas and section separators.
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, X } from "lucide-react";
import { useApp } from "../context";
import { itemRise } from "./ui";

// A headline KPI tile. Clickable tiles carry a soft "Détail" affordance.
export function Kpi({ icon: Icon, label, value, grad, sub, onClick }) {
  return (
    <motion.button
      type="button"
      variants={itemRise}
      onClick={onClick}
      disabled={!onClick}
      whileHover={onClick ? { y: -3 } : undefined}
      whileTap={onClick ? { scale: 0.98 } : undefined}
      className={`group relative overflow-hidden rounded-2xl ${grad} p-5 text-start text-white shadow-lift transition-all ${
        onClick ? "cursor-pointer hover:brightness-110" : "cursor-default"
      }`}
    >
      <div className="flex items-start justify-between">
        <Icon size={20} className="opacity-85" />
        {onClick && (
          <span className="flex items-center gap-0.5 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold opacity-0 transition-opacity group-hover:opacity-100">
            Détail <ChevronRight size={11} />
          </span>
        )}
      </div>
      <p className="mt-3 text-[11px] font-medium uppercase tracking-wide opacity-80">{label}</p>
      <p className="mt-0.5 font-mono text-[22px] font-bold leading-tight">{value}</p>
      {sub && <p className="mt-1 text-[11px] opacity-75">{sub}</p>}
      <div className="pointer-events-none absolute -bottom-6 -end-6 h-24 w-24 rounded-full bg-white/10 blur-xl" />
    </motion.button>
  );
}

// A white card that opens a calculation modal when clicked.
export function DrillCard({ icon: Icon, title, tone = "grad-primary", badge, children, onClick }) {
  return (
    <motion.div
      variants={itemRise}
      onClick={onClick}
      whileHover={onClick ? { y: -2 } : undefined}
      className={`card p-5 ${onClick ? "cursor-pointer transition-shadow hover:shadow-lift" : ""}`}
    >
      <div className="mb-4 flex items-center gap-2">
        <div className={`rounded-lg ${tone} p-1.5 text-white`}><Icon size={14} /></div>
        <h3 className="text-sm font-bold text-primary-900">{title}</h3>
        <span className="ms-auto flex items-center gap-2">
          {badge}
          {onClick && <ChevronRight size={15} className="text-primary-300" />}
        </span>
      </div>
      {children}
    </motion.div>
  );
}

// Full-screen calculation modal — renders one or more tables of figures.
export function CalcModal({ open, onClose, icon: Icon, title, subtitle, children, tone = "grad-primary" }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto p-4 sm:p-8"
          style={{ backgroundColor: "rgba(30,20,60,0.45)" }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            className="card my-auto w-full max-w-3xl overflow-hidden"
            initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
          >
            <div className="flex items-center gap-3 border-b border-primary-100/70 bg-gradient-to-r from-primary-50 to-white px-6 py-4">
              <div className={`rounded-xl ${tone} p-2 text-white shadow-lift`}><Icon size={18} /></div>
              <div>
                <h3 className="text-base font-bold text-primary-900">{title}</h3>
                {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
              </div>
              <button onClick={onClose} className="ms-auto rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-primary-50 hover:text-primary-700">
                <X size={18} />
              </button>
            </div>
            <div className="max-h-[72vh] overflow-y-auto px-6 py-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// A detailed line-item table used inside the calculation modals.
export function CalcTable({ columns, rows, foot }) {
  const { t } = useApp();
  return (
    <div className="overflow-x-auto rounded-xl border border-primary-100">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-primary-50/70">
            {columns.map((c, i) => (
              <th key={i} className={`px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-primary-700 ${c.num ? "text-end" : "text-start"}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={columns.length} className="px-3 py-6 text-center text-xs text-slate-400">{t("Aucune donnée")}</td></tr>
          )}
          {rows.map((r, ri) => (
            <tr key={ri} className="border-t border-primary-50 hover:bg-primary-50/30">
              {columns.map((c, ci) => (
                <td key={ci} className={`px-3 py-2.5 ${c.num ? "text-end font-mono" : "text-start"} ${c.cls?.(r) || "text-slate-700"}`}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr className="border-t-2 border-primary-200 bg-primary-50/50 font-bold">
              {foot.map((f, i) => (
                <td key={i} className={`px-3 py-2.5 ${f.num ? "text-end font-mono" : "text-start"} ${f.cls || "text-primary-900"}`}>
                  {f.value}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

// A boxed formula breakdown: label / operator / value lines ending in a result.
export function Formula({ lines, result }) {
  return (
    <div className="rounded-xl border border-primary-100 bg-surface p-4">
      <div className="space-y-2">
        {lines.map((l, i) => (
          <div key={i} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-[13px] text-slate-600">
              {l.op && <span className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-xs font-bold ${
                l.op === "+" ? "bg-emerald-100 text-emerald-700" : l.op === "−" ? "bg-rose-100 text-rose-600" : "bg-slate-100 text-slate-500"
              }`}>{l.op}</span>}
              {l.label}
            </span>
            <span className={`font-mono text-sm font-semibold ${l.color || "text-slate-800"}`}>{l.value}</span>
          </div>
        ))}
      </div>
      {result && (
        <div className="mt-3 flex items-center justify-between gap-3 border-t-2 border-primary-200 pt-3">
          <span className="text-sm font-bold text-primary-900">{result.label}</span>
          <span className={`font-mono text-lg font-bold ${result.color || "text-primary-900"}`}>{result.value}</span>
        </div>
      )}
    </div>
  );
}

export function SectionTitle({ children }) {
  return (
    <motion.h2 variants={itemRise} className="mt-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
      <span className="h-px flex-1 bg-gradient-to-r from-primary-200 to-transparent" />
      {children}
      <span className="h-px flex-1 bg-gradient-to-l from-primary-200 to-transparent" />
    </motion.h2>
  );
}

// Horizontal ranking bar — products / services / clients leaderboards.
export function RankBar({ label, sub, value, max, money = true, fmt, color = "grad-primary" }) {
  const pct = max > 0 ? Math.max(3, (value / max) * 100) : 3;
  return (
    <div className="py-1.5">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[12.5px] font-medium text-slate-600">{label}</span>
        <span className="shrink-0 font-mono text-[12.5px] font-bold text-primary-900">
          {money && fmt ? fmt(value) : value}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-primary-50">
        <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className={`h-full rounded-full ${color}`} />
      </div>
      {sub && <p className="mt-0.5 text-[11px] text-slate-400">{sub}</p>}
    </div>
  );
}
