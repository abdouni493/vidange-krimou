// ===== Encaissements par mode de règlement : espèces / TPE =====
//
// Un seul bloc partagé par la Caisse, les Rapports et l'Analyse : deux tuiles
// cliquables (espèces, TPE) avec leur part du total et leur répartition
// réparations / ventes, puis une fenêtre listant chaque règlement du mode.
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Banknote, CreditCard, ChevronRight, Wrench, Tag } from "lucide-react";
import { useApp } from "../context";
import { fmtMoney, fmtDate, methodOf, clientNameOf, inRange } from "../store";
import { itemRise, Seg } from "./ui";
import { CalcModal, CalcTable, Formula } from "./drill";

/**
 * Tous les règlements clients (réparations non annulées + ventes du comptoir),
 * enrichis de quoi les afficher. Filtrés sur la période si `from`/`to` sont
 * donnés.
 */
export function clientPaymentsOf(db, t, from, to) {
  const out = [];
  for (const r of db.repairs || []) {
    if (r.status === "canceled") continue;
    for (const p of r.payments || []) {
      out.push({
        ...p, amount: Number(p.amount) || 0, method: methodOf(p),
        kind: "repair", source: r.type === "appointment" ? "Rendez-vous" : "Réparation",
        ref: `FAC-${String(r.id).slice(-6).toUpperCase()}`,
        clientName: clientNameOf(db, r.clientId, t),
      });
    }
  }
  for (const s of db.sales || []) {
    for (const p of s.payments || []) {
      out.push({
        ...p, amount: Number(p.amount) || 0, method: methodOf(p),
        kind: "sale", source: "Vente", ref: s.ref,
        clientName: clientNameOf(db, s.clientId, t),
      });
    }
  }
  return out
    .filter((p) => p.amount > 0 && (!from && !to ? true : inRange(p.date, from, to)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

/** Totaux par mode et par origine. */
export function methodStats(payments) {
  const blank = () => ({ total: 0, count: 0, repair: 0, sale: 0 });
  const st = { cash: blank(), tpe: blank(), total: 0 };
  for (const p of payments) {
    const m = st[p.method];
    m.total += p.amount; m.count += 1; m[p.kind] += p.amount;
    st.total += p.amount;
  }
  return st;
}

const TONES = {
  cash: { grad: "bg-gradient-to-br from-emerald-500 to-teal-600", text: "text-emerald-600", bar: "bg-emerald-500", icon: Banknote, label: "Espèces" },
  tpe: { grad: "bg-gradient-to-br from-sky-500 to-blue-600", text: "text-sky-600", bar: "bg-sky-500", icon: CreditCard, label: "TPE" },
};

function MethodTile({ m, stats, onClick }) {
  const { t } = useApp();
  const tone = TONES[m];
  const s = stats[m];
  const share = stats.total > 0 ? Math.round((s.total / stats.total) * 100) : 0;
  const Icon = tone.icon;
  return (
    <motion.button type="button" variants={itemRise} onClick={onClick} whileHover={{ y: -3 }}
      className="group cursor-pointer rounded-2xl border border-primary-100 bg-white p-4 text-start shadow-sm transition-shadow hover:shadow-lift">
      <div className="flex items-center gap-2.5">
        <div className={`rounded-xl ${tone.grad} p-2 text-white shadow-lift`}><Icon size={16} /></div>
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wide text-slate-500">{t(tone.label)}</p>
          <p className="text-[11px] text-slate-400">{s.count} {t("règlement(s)")} · {share}%</p>
        </div>
        <ChevronRight size={15} className="ms-auto text-primary-300 transition-transform group-hover:translate-x-0.5" />
      </div>
      <p className={`mt-3 font-mono text-[22px] font-bold ${tone.text}`}>{fmtMoney(s.total)}</p>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-primary-50">
        <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${share}%` }} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px]">
        <div className="rounded-lg bg-surface px-2 py-1.5">
          <p className="flex items-center gap-1 text-slate-400"><Wrench size={11} /> {t("Réparations")}</p>
          <p className="font-mono font-semibold text-primary-900">{fmtMoney(s.repair)}</p>
        </div>
        <div className="rounded-lg bg-surface px-2 py-1.5">
          <p className="flex items-center gap-1 text-slate-400"><Tag size={11} /> {t("Ventes")}</p>
          <p className="font-mono font-semibold text-primary-900">{fmtMoney(s.sale)}</p>
        </div>
      </div>
    </motion.button>
  );
}

/**
 * Bloc « Espèces / TPE ». `payments` : sortie de `clientPaymentsOf` (déjà
 * filtrée sur la période voulue).
 */
export function PayMethodBreakdown({ payments, title }) {
  const { t, lang } = useApp();
  const [open, setOpen] = useState(null);        // "cash" | "tpe" | null
  const [origin, setOrigin] = useState("all");   // all | repair | sale
  const stats = useMemo(() => methodStats(payments), [payments]);

  const rows = useMemo(
    () => payments.filter((p) => p.method === open && (origin === "all" || p.kind === origin)),
    [payments, open, origin]
  );
  const rowsTotal = rows.reduce((s, p) => s + p.amount, 0);
  const tone = open ? TONES[open] : TONES.cash;

  return (
    <motion.div variants={itemRise} className="card p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="rounded-lg grad-primary p-1.5 text-white"><CreditCard size={14} /></div>
        <h3 className="text-sm font-bold text-primary-900">{title || t("Encaissements par mode de paiement")}</h3>
        <span className="ms-auto font-mono text-sm font-bold text-primary-900">{fmtMoney(stats.total)}</span>
      </div>

      {/* Barre de répartition espèces | TPE */}
      <div className="mb-4 flex h-2.5 w-full overflow-hidden rounded-full bg-primary-50">
        {stats.total > 0 && (
          <>
            <div className="h-full bg-emerald-500" style={{ width: `${(stats.cash.total / stats.total) * 100}%` }} />
            <div className="h-full bg-sky-500" style={{ width: `${(stats.tpe.total / stats.total) * 100}%` }} />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <MethodTile m="cash" stats={stats} onClick={() => { setOrigin("all"); setOpen("cash"); }} />
        <MethodTile m="tpe" stats={stats} onClick={() => { setOrigin("all"); setOpen("tpe"); }} />
      </div>

      <CalcModal open={!!open} onClose={() => setOpen(null)} icon={tone.icon} tone={tone.grad}
        title={`${t("Détail")} — ${t(tone.label)}`}
        subtitle={t("Chaque règlement client reçu avec ce mode sur la période")}>
        {open && (
          <div className="space-y-4">
            <Formula
              lines={[
                { op: "+", label: t("Réparations & RDV"), value: fmtMoney(stats[open].repair), color: tone.text },
                { op: "+", label: t("Ventes au comptoir"), value: fmtMoney(stats[open].sale), color: tone.text },
              ]}
              result={{ label: `${t("Total")} ${t(tone.label)}`, value: fmtMoney(stats[open].total), color: tone.text }}
            />
            <Seg value={origin} onChange={setOrigin} options={[
              { value: "all", label: t("Tous") },
              { value: "repair", label: t("Réparations") },
              { value: "sale", label: t("Ventes") },
            ]} />
            <CalcTable
              columns={[
                { label: t("Date"), render: (p) => fmtDate(p.date, lang), cls: () => "text-slate-500" },
                { label: t("Origine"), render: (p) => t(p.source) },
                { label: t("Référence"), render: (p) => p.ref, cls: () => "font-mono text-primary-900" },
                { label: t("Client"), render: (p) => p.clientName },
                { label: t("Montant"), num: true, render: (p) => fmtMoney(p.amount), cls: () => `font-semibold ${tone.text}` },
              ]}
              rows={rows}
              foot={[
                { value: `${rows.length} ${t("règlement(s)")}` }, { value: "" }, { value: "" }, { value: "" },
                { value: fmtMoney(rowsTotal), num: true, cls: tone.text },
              ]}
            />
          </div>
        )}
      </CalcModal>
    </motion.div>
  );
}
