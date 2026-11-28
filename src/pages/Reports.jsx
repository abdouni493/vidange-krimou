import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart3, Wallet, ShoppingCart, Receipt, TrendingUp, UserX, Truck,
  HardHat, Boxes, Landmark, Printer, Wrench, Tag,
  Percent, ChevronRight, X,
} from "lucide-react";
import { useApp } from "../context";
import {
  dayOffset, todayISO, fmtMoney, fmtDate, paidOf, inRange, printHTML, esc,
  saleAmounts, repairItemPrice, clientNameOf,
} from "../store";
import {
  Btn, Field, Input, PageHeader, MoneyLine, Badge, Seg,
  listStagger, itemRise,
} from "../components/ui";

/* ============================================================================
 * Small building blocks
 * ========================================================================== */

// A headline KPI tile. Clickable tiles carry a soft "voir le détail" affordance.
function Kpi({ icon: Icon, label, value, grad, sub, onClick, delay = 0 }) {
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
      style={{ transitionDelay: `${delay}ms` }}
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
function DrillCard({ icon: Icon, title, tone = "grad-primary", badge, children, onClick }) {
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
function CalcModal({ open, onClose, icon: Icon, title, subtitle, children }) {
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
              <div className="rounded-xl grad-primary p-2 text-white shadow-lift"><Icon size={18} /></div>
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
function CalcTable({ columns, rows, foot }) {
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
function Formula({ lines, result }) {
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

function SectionTitle({ children }) {
  return (
    <motion.h2 variants={itemRise} className="mt-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
      <span className="h-px flex-1 bg-gradient-to-r from-primary-200 to-transparent" />
      {children}
      <span className="h-px flex-1 bg-gradient-to-l from-primary-200 to-transparent" />
    </motion.h2>
  );
}

/* ============================================================================
 * Reports page
 * ========================================================================== */

const PRESETS = {
  today: () => ({ from: todayISO(), to: todayISO() }),
  week: () => ({ from: dayOffset(-7), to: todayISO() }),
  month: () => ({ from: dayOffset(-30), to: todayISO() }),
  year: () => ({ from: dayOffset(-365), to: todayISO() }),
};

export default function Reports() {
  const { db, t, lang } = useApp();
  const [preset, setPreset] = useState("month");
  const [period, setPeriod] = useState({ from: dayOffset(-30), to: todayISO() });
  const [report, setReport] = useState(null);
  const [modal, setModal] = useState(null); // calculation drill-down key

  const range = preset === "period" ? period : PRESETS[preset]();

  const generate = () => {
    const { from, to } = preset === "period" ? period : PRESETS[preset]();
    const within = (iso) => inRange(iso, from, to);

    const repairs = db.repairs.filter((r) => within(r.dateIn));
    const finalized = repairs.filter((r) => r.status === "finalized");
    const pending = repairs.filter((r) => r.status === "pending");
    const canceled = repairs.filter((r) => r.status === "canceled");
    const active = repairs.filter((r) => r.status !== "canceled");

    // ---------- Repairs / appointments totals ----------
    const repairsTotal = active.reduce((s, r) => s + Number(r.total), 0);
    const repairsPaid = db.repairs.filter((r) => r.status !== "canceled")
      .flatMap((r) => r.payments || []).filter((p) => within(p.date))
      .reduce((s, p) => s + Number(p.amount), 0);

    // ---------- Counter (direct) sales ----------
    const sales = (db.sales || []).filter((s) => within(s.date));
    const posTotal = sales.reduce((s, x) => s + saleAmounts(x).total, 0);
    const posPaid = (db.sales || []).flatMap((s) => s.payments || [])
      .filter((p) => within(p.date)).reduce((s, p) => s + Number(p.amount), 0);
    const posItems = sales.reduce((n, s) => n + (s.items || []).reduce((m, it) => m + (Number(it.qty) || 0), 0), 0);
    const posDiscount = sales.reduce((s, x) => s + saleAmounts(x).discount, 0);

    // ---------- Detailed product movement, SPLIT by stream ----------
    const makeMap = () => new Map();
    const addPart = (map, productId, qty, unitSale) => {
      const p = db.products.find((x) => x.id === productId);
      const row = map.get(productId) || {
        id: productId, name: p?.name || t("Produit supprimé"),
        brand: p?.brand || "", qty: 0, revenue: 0, cost: 0,
      };
      row.qty += qty;
      row.revenue += unitSale * qty;
      row.cost += (Number(p?.purchasePrice) || 0) * qty;
      map.set(productId, row);
    };

    const repairPartsMap = makeMap();
    active.forEach((r) => (r.products || []).forEach((it) => {
      const p = db.products.find((x) => x.id === it.productId);
      addPart(repairPartsMap, it.productId, Number(it.qty) || 0, repairItemPrice(it, p));
    }));
    const posPartsMap = makeMap();
    sales.forEach((s) => (s.items || []).forEach((it) =>
      addPart(posPartsMap, it.productId, Number(it.qty) || 0, Number(it.price) || 0)));

    const finalizeRows = (map) => [...map.values()]
      .map((r) => ({ ...r, margin: r.revenue - r.cost, unitSale: r.qty ? r.revenue / r.qty : 0, unitCost: r.qty ? r.cost / r.qty : 0 }))
      .sort((a, b) => b.revenue - a.revenue);

    const repairPartRows = finalizeRows(repairPartsMap);
    const posPartRows = finalizeRows(posPartsMap);

    const sum = (rows, k) => rows.reduce((s, r) => s + r[k], 0);
    const repairPartsRevenue = sum(repairPartRows, "revenue");
    const repairPartsCost = sum(repairPartRows, "cost");
    const repairPartsQty = sum(repairPartRows, "qty");
    const posRevenue = sum(posPartRows, "revenue");
    const posCost = sum(posPartRows, "cost");

    // ---------- Services / main d'œuvre (always from repairs) ----------
    const svcMap = new Map();
    active.forEach((r) => (r.services || []).forEach((it) => {
      let name, price, key;
      if (it.serviceId) {
        const sv = db.services.find((x) => x.id === it.serviceId);
        if (!sv) return;
        name = sv.name; price = Number(sv.price) || 0; key = it.serviceId;
      } else {
        name = it.name || t("Service"); price = Number(it.price) || 0; key = `custom-${name}`;
      }
      const row = svcMap.get(key) || { id: key, name, count: 0, revenue: 0 };
      row.count += 1; row.revenue += price;
      svcMap.set(key, row);
    }));
    const serviceRows = [...svcMap.values()].sort((a, b) => b.revenue - a.revenue);
    const servicesRevenue = sum(serviceRows, "revenue");
    const servicesCount = sum(serviceRows, "count");

    // ---------- Product margin aggregates ----------
    const productsRevenue = repairPartsRevenue + posRevenue;
    const productsCost = repairPartsCost + posCost;
    const productsMargin = productsRevenue - productsCost;

    // ---------- Both streams together ----------
    const salesTotal = repairsTotal + posTotal;
    const salesPaid = repairsPaid + posPaid;

    // ---------- Outgoings ----------
    const purchases = db.purchases.filter((a) => within(a.date));
    const purchTotal = purchases.reduce((s, a) => s + Number(a.total), 0);
    const purchPaid = db.purchases.flatMap((a) => a.payments || [])
      .filter((p) => within(p.date)).reduce((s, p) => s + Number(p.amount), 0);

    const expenses = db.expenses.filter((e) => within(e.date));
    const expTotal = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const expByCat = {};
    expenses.forEach((e) => {
      const name = db.expenseCategories.find((c) => c.id === e.categoryId)?.name || "—";
      expByCat[name] = (expByCat[name] || 0) + Number(e.amount);
    });

    const caisse = db.caisse.filter((x) => within(x.date));
    const caisseByCat = {};
    caisse.forEach((x) => {
      const name = db.caisseCategories.find((c) => c.id === x.categoryId)?.name || "—";
      const key = `${x.type === "deposit" ? t("Dépôt") : t("Retrait")} · ${name}`;
      caisseByCat[key] = (caisseByCat[key] || 0) + Number(x.amount) * (x.type === "deposit" ? 1 : -1);
    });

    const workerPays = db.workers.flatMap((w) =>
      (w.payments || []).filter((p) => within(p.date))
        .map((p) => ({ ...p, worker: w.fullName }))
    );
    const workerTotal = workerPays.reduce((s, p) => s + Number(p.amount), 0);

    const clientDebts = db.clients.map((c) => {
      const rest = db.repairs
        .filter((r) => r.clientId === c.id && r.status !== "canceled")
        .reduce((s, r) => s + Math.max(0, Number(r.total) - paidOf(r.payments)), 0)
        + (db.sales || []).filter((s) => s.clientId === c.id)
          .reduce((s, x) => s + saleAmounts(x).rest, 0);
      return { name: c.name, phone: c.phone, rest };
    }).filter((x) => x.rest > 0).sort((a, b) => b.rest - a.rest);

    const supplierDebts = db.suppliers.map((s) => {
      const rest = db.purchases
        .filter((a) => a.supplierId === s.id)
        .reduce((sum, a) => sum + Math.max(0, Number(a.total) - paidOf(a.payments)), 0);
      return { name: s.name, rest };
    }).filter((x) => x.rest > 0).sort((a, b) => b.rest - a.rest);

    const stockValue = db.products.reduce((s, p) => s + Number(p.qtyCurrent) * Number(p.purchasePrice), 0);
    const lowStock = db.products.filter((p) => Number(p.qtyCurrent) <= Number(p.minQty));

    const invs = (db.inventaires || []).filter((i) => i.comparison && within(i.date));
    const invLoss = invs.reduce((s, i) => s + (Number(i.comparison.lossValue) || 0), 0);
    const invGain = invs.reduce((s, i) => s + (Number(i.comparison.gainValue) || 0), 0);

    // Cash net result (what the till actually gained)
    const gain = salesPaid - purchPaid - expTotal - workerTotal;

    setReport({
      from, to,
      finalized, pending, canceled, active,
      salesTotal, salesPaid,
      repairsTotal, repairsPaid, sales, posTotal, posPaid, posItems, posDiscount,
      repairPartRows, posPartRows, serviceRows,
      repairPartsRevenue, repairPartsCost, repairPartsQty, posRevenue, posCost,
      servicesRevenue, servicesCount,
      productsRevenue, productsCost, productsMargin,
      purchases, purchTotal, purchPaid, expenses, expTotal, expByCat,
      caisseByCat, workerPays, workerTotal, clientDebts, supplierDebts,
      stockValue, lowStock, gain, invs, invLoss, invGain,
      clientDebtTotal: clientDebts.reduce((s, x) => s + x.rest, 0),
      supplierDebtTotal: supplierDebts.reduce((s, x) => s + x.rest, 0),
    });
    setModal(null);
  };

  const r = report;
  const marginPct = r && r.productsRevenue > 0 ? Math.round((r.productsMargin / r.productsRevenue) * 100) : 0;

  /* ---------- Print ---------- */
  const print = () => {
    if (!r) return;
    const line = (l, v) => `<tr><td>${l}</td><td style="text-align:end">${v}</td></tr>`;
    const rows = (arr, cells) => arr.map(cells).join("") || line(t("Aucune donnée"), "—");
    printHTML(`${t("Rapport de la période")} ${r.from} → ${r.to}`, `
      <div class="head"><div><h1>${esc(db.settings.name || "")}</h1><p class="muted">${esc(db.settings.address || "")}</p></div>
      <div style="text-align:end"><span class="badge">${t("Rapports")}</span><p class="muted">${fmtDate(r.from)} → ${fmtDate(r.to)}</p></div></div>
      <h2>${t("Résumé")}</h2>
      <table>
        ${line(`<b>${t("Chiffre d'affaires (encaissé)")}</b>`, `<b>${fmtMoney(r.salesPaid)}</b>`)}
        ${line(`&nbsp;&nbsp;${t("dont ventes comptoir")}`, fmtMoney(r.posPaid))}
        ${line(`&nbsp;&nbsp;${t("dont réparations")}`, fmtMoney(r.repairsPaid))}
        ${line(t("Chiffre d'affaires (facturé)"), fmtMoney(r.salesTotal))}
        ${line(t("Achats de la période"), fmtMoney(r.purchPaid))}
        ${line(t("Dépenses"), fmtMoney(r.expTotal))}
        ${line(t("Paiements employés"), fmtMoney(r.workerTotal))}
        ${line(`<b>${t("Résultat net (caisse)")}</b>`, `<b>${fmtMoney(r.gain)}</b>`)}
      </table>
      <h2>${t("Produits vendus — réparations")}</h2>
      <table>
        <tr><th>${t("Produit")}</th><th style="text-align:end">${t("Qté")}</th><th style="text-align:end">${t("Vente")}</th><th style="text-align:end">${t("Coût")}</th><th style="text-align:end">${t("Marge")}</th></tr>
        ${rows(r.repairPartRows, (p) => `<tr><td>${esc(p.name)}</td><td style="text-align:end">${p.qty}</td><td style="text-align:end">${fmtMoney(p.revenue)}</td><td style="text-align:end">${fmtMoney(p.cost)}</td><td style="text-align:end">${fmtMoney(p.margin)}</td></tr>`)}
        ${line(`<b>${t("Total")}</b>`, `<b>${fmtMoney(r.repairPartsRevenue)}</b>`)}
      </table>
      <h2>${t("Produits vendus — vente directe")}</h2>
      <table>
        <tr><th>${t("Produit")}</th><th style="text-align:end">${t("Qté")}</th><th style="text-align:end">${t("Vente")}</th><th style="text-align:end">${t("Coût")}</th><th style="text-align:end">${t("Marge")}</th></tr>
        ${rows(r.posPartRows, (p) => `<tr><td>${esc(p.name)}</td><td style="text-align:end">${p.qty}</td><td style="text-align:end">${fmtMoney(p.revenue)}</td><td style="text-align:end">${fmtMoney(p.cost)}</td><td style="text-align:end">${fmtMoney(p.margin)}</td></tr>`)}
        ${line(`<b>${t("Total")}</b>`, `<b>${fmtMoney(r.posRevenue)}</b>`)}
      </table>
      <h2>${t("Services & main d'œuvre")}</h2>
      <table>
        <tr><th>${t("Service")}</th><th style="text-align:end">${t("Fois")}</th><th style="text-align:end">${t("Revenu")}</th></tr>
        ${rows(r.serviceRows, (s) => `<tr><td>${esc(s.name)}</td><td style="text-align:end">${s.count}</td><td style="text-align:end">${fmtMoney(s.revenue)}</td></tr>`)}
        ${line(`<b>${t("Total main d'œuvre")}</b>`, `<b>${fmtMoney(r.servicesRevenue)}</b>`)}
      </table>
      <h2>${t("Marge sur produits")}</h2>
      <table>
        ${line(t("Vendu (prix de vente)"), fmtMoney(r.productsRevenue))}
        ${line(t("Coût d'achat"), fmtMoney(r.productsCost))}
        ${line(`<b>${t("Marge brute")}</b>`, `<b>${fmtMoney(r.productsMargin)} (${marginPct}%)</b>`)}
      </table>
      <h2>${t("Dépenses par catégorie")}</h2>
      <table>${Object.entries(r.expByCat).map(([k, v]) => line(esc(k), fmtMoney(v))).join("") || line("—", "—")}</table>
      <h2>${t("Dettes clients")}</h2>
      <table>${r.clientDebts.map((c) => line(esc(`${c.name} (${c.phone || ""})`), fmtMoney(c.rest))).join("") || line("—", "—")}</table>
      <h2>${t("Dettes fournisseurs")}</h2>
      <table>${r.supplierDebts.map((s) => line(esc(s.name), fmtMoney(s.rest))).join("") || line("—", "—")}</table>
    `);
  };

  /* ---------- Reusable column sets ---------- */
  const productCols = [
    { label: t("Produit"), render: (p) => (
      <div><span className="font-semibold text-primary-900">{p.name}</span>{p.brand && <span className="ms-1 text-xs text-slate-400">· {p.brand}</span>}</div>
    ) },
    { label: t("Qté"), num: true, render: (p) => p.qty },
    { label: t("PU vente"), num: true, render: (p) => fmtMoney(p.unitSale) },
    { label: t("Total vente"), num: true, render: (p) => fmtMoney(p.revenue), cls: () => "font-semibold text-emerald-600" },
    { label: t("PU achat"), num: true, render: (p) => fmtMoney(p.unitCost) },
    { label: t("Coût total"), num: true, render: (p) => fmtMoney(p.cost), cls: () => "text-slate-500" },
    { label: t("Marge"), num: true, render: (p) => fmtMoney(p.margin), cls: (p) => p.margin >= 0 ? "font-semibold text-primary-700" : "font-semibold text-red-500" },
  ];

  return (
    <div>
      <PageHeader title={t("Rapports")} subtitle={t("Analysez votre activité, pièce par pièce et service par service")}
        actions={r && <Btn variant="soft" icon={Printer} onClick={print}>{t("Imprimer")}</Btn>} />

      {/* Period selector */}
      <div className="card mb-6 flex flex-wrap items-end gap-4 p-5">
        <div>
          <p className="label">{t("Période")}</p>
          <Seg value={preset} onChange={setPreset} options={[
            { value: "today", label: t("Aujourd'hui") },
            { value: "week", label: t("7 derniers jours") },
            { value: "month", label: t("30 derniers jours") },
            { value: "year", label: t("1 an") },
            { value: "period", label: t("Personnalisée") },
          ]} />
        </div>
        <AnimatePresence>
          {preset === "period" && (
            <motion.div initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }} className="flex items-end gap-3 overflow-hidden">
              <Field label={t("Date de début")}>
                <Input type="date" value={period.from} onChange={(e) => setPeriod({ ...period, from: e.target.value })} className="input w-40" />
              </Field>
              <Field label={t("Date de fin")}>
                <Input type="date" value={period.to} onChange={(e) => setPeriod({ ...period, to: e.target.value })} className="input w-40" />
              </Field>
            </motion.div>
          )}
        </AnimatePresence>
        <Btn icon={BarChart3} onClick={generate} className="ms-auto">{t("Générer le rapport")}</Btn>
      </div>

      {!r ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          className="card flex flex-col items-center gap-3 px-6 py-20 text-center">
          <div className="rounded-2xl grad-primary p-4 text-white shadow-lift"><BarChart3 size={30} /></div>
          <p className="text-sm text-slate-500">{t("Sélectionnez une période et cliquez sur Générer")}</p>
          <p className="max-w-md text-xs text-slate-400">{t("Chaque carte est cliquable : ouvrez-la pour voir le détail des calculs, produit par produit et service par service.")}</p>
        </motion.div>
      ) : (
        <motion.div key={`${r.from}-${r.to}`} variants={listStagger} initial="hidden" animate="show" className="space-y-6">
          <p className="text-xs font-medium text-slate-400">{fmtDate(r.from, lang)} → {fmtDate(r.to, lang)}</p>

          {/* ===== Headline KPIs ===== */}
          <SectionTitle>{t("Vue d'ensemble")}</SectionTitle>
          <motion.div variants={itemRise} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi icon={Wallet} label={t("Chiffre d'affaires")} value={fmtMoney(r.salesPaid)} grad="grad-primary"
              sub={`${t("Facturé")} ${fmtMoney(r.salesTotal)}`} onClick={() => setModal("ca")} />
            <Kpi icon={Percent} label={t("Marge produits")} value={fmtMoney(r.productsMargin)}
              grad="bg-gradient-to-br from-violet-500 to-fuchsia-600" sub={`${marginPct}% ${t("de marge")}`} onClick={() => setModal("margin")} />
            <Kpi icon={Wrench} label={t("Main d'œuvre")} value={fmtMoney(r.servicesRevenue)}
              grad="bg-gradient-to-br from-sky-500 to-blue-600" sub={`${r.servicesCount} ${t("prestations")}`} onClick={() => setModal("services")} />
            <Kpi icon={TrendingUp} label={t("Résultat net (caisse)")} value={fmtMoney(r.gain)}
              grad={r.gain >= 0 ? "bg-gradient-to-br from-emerald-500 to-teal-600" : "bg-gradient-to-br from-rose-500 to-red-600"}
              onClick={() => setModal("profit")} />
          </motion.div>

          {/* ===== Revenue streams — products & services ===== */}
          <SectionTitle>{t("D'où vient l'argent")}</SectionTitle>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            {/* Products via repairs */}
            <DrillCard icon={Wrench} title={t("Produits vendus — réparations")}
              tone="grad-accent" badge={<Badge color="orange">{r.repairPartRows.length}</Badge>}
              onClick={() => setModal("repairParts")}>
              <div className="space-y-1.5">
                <MoneyLine label={t("Chiffre d'affaires")} value={fmtMoney(r.repairPartsRevenue)} color="text-emerald-600" />
                <MoneyLine label={t("Coût d'achat")} value={fmtMoney(r.repairPartsCost)} color="text-slate-500" />
                <div className="border-t border-primary-100 pt-2">
                  <MoneyLine label={t("Marge brute")} value={fmtMoney(r.repairPartsRevenue - r.repairPartsCost)}
                    color="text-primary-700" big />
                </div>
                <p className="pt-1 text-[11px] text-slate-400">{r.repairPartsQty} {t("pièces posées")}</p>
              </div>
            </DrillCard>

            {/* Products via direct sale */}
            <DrillCard icon={Tag} title={t("Produits vendus — vente directe")}
              tone="bg-gradient-to-br from-emerald-500 to-teal-600" badge={<Badge color="green">{r.posPartRows.length}</Badge>}
              onClick={() => setModal("posParts")}>
              <div className="space-y-1.5">
                <MoneyLine label={t("Chiffre d'affaires")} value={fmtMoney(r.posRevenue)} color="text-emerald-600" />
                <MoneyLine label={t("Coût d'achat")} value={fmtMoney(r.posCost)} color="text-slate-500" />
                <div className="border-t border-primary-100 pt-2">
                  <MoneyLine label={t("Marge brute")} value={fmtMoney(r.posRevenue - r.posCost)} color="text-primary-700" big />
                </div>
                <p className="pt-1 text-[11px] text-slate-400">{r.posItems} {t("articles vendus")}{r.posDiscount > 0 ? ` · ${t("réductions")} ${fmtMoney(r.posDiscount)}` : ""}</p>
              </div>
            </DrillCard>

            {/* Services / main d'oeuvre */}
            <DrillCard icon={HardHat} title={t("Services & main d'œuvre")}
              tone="bg-gradient-to-br from-sky-500 to-blue-600" badge={<Badge color="blue">{r.serviceRows.length}</Badge>}
              onClick={() => setModal("services")}>
              <div className="space-y-1.5">
                {r.serviceRows.slice(0, 4).map((s) => (
                  <MoneyLine key={s.id} label={`${s.name} · ${s.count}×`} value={fmtMoney(s.revenue)} />
                ))}
                {r.serviceRows.length === 0 && <p className="text-xs text-slate-400">{t("Aucun service sur la période")}</p>}
                <div className="border-t border-primary-100 pt-2">
                  <MoneyLine label={t("Total main d'œuvre")} value={fmtMoney(r.servicesRevenue)} color="text-sky-600" big />
                </div>
              </div>
            </DrillCard>
          </div>

          {/* ===== Activity ===== */}
          <SectionTitle>{t("Activité")}</SectionTitle>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <DrillCard icon={Wallet} title={t("Réparations & RDV")}
              badge={<Badge>{r.active.length + r.canceled.length}</Badge>} onClick={() => setModal("repairs")}>
              <div className="space-y-1.5">
                <MoneyLine label={`${r.finalized.length} ${t("finalisées")}`} value={fmtMoney(r.finalized.reduce((s, x) => s + Number(x.total), 0))} />
                <MoneyLine label={`${r.pending.length} ${t("en attente")}`} value={fmtMoney(r.pending.reduce((s, x) => s + Number(x.total), 0))} />
                <MoneyLine label={`${r.canceled.length} ${t("annulées")}`} value="—" color="text-slate-400" />
                <div className="border-t border-primary-100 pt-2">
                  <MoneyLine label={t("Total facturé")} value={fmtMoney(r.repairsTotal)} big />
                  <MoneyLine label={t("Payé")} value={fmtMoney(r.repairsPaid)} color="text-emerald-600" />
                </div>
              </div>
            </DrillCard>

            <DrillCard icon={ShoppingCart} title={t("Achats de la période")}
              tone="bg-gradient-to-br from-sky-500 to-blue-600" badge={<Badge color="blue">{r.purchases.length}</Badge>}
              onClick={() => setModal("purchases")}>
              <div className="space-y-1.5">
                {r.purchases.slice(0, 4).map((a) => (
                  <MoneyLine key={a.id} label={`${a.ref} · ${db.suppliers.find((s) => s.id === a.supplierId)?.name || "—"}`} value={fmtMoney(a.total)} />
                ))}
                {r.purchases.length === 0 && <p className="text-xs text-slate-400">{t("Aucun achat")}</p>}
                <div className="border-t border-primary-100 pt-2">
                  <MoneyLine label={t("Total")} value={fmtMoney(r.purchTotal)} big />
                  <MoneyLine label={t("Payé")} value={fmtMoney(r.purchPaid)} color="text-emerald-600" />
                </div>
              </div>
            </DrillCard>

            <DrillCard icon={Receipt} title={t("Dépenses par catégorie")}
              tone="grad-accent" badge={<Badge color="orange">{r.expenses.length}</Badge>} onClick={() => setModal("expenses")}>
              <div className="space-y-1.5">
                {Object.entries(r.expByCat).slice(0, 4).map(([k, v]) => <MoneyLine key={k} label={k} value={fmtMoney(v)} />)}
                {Object.keys(r.expByCat).length === 0 && <p className="text-xs text-slate-400">{t("Aucune dépense")}</p>}
                <div className="border-t border-primary-100 pt-2">
                  <MoneyLine label={t("Total")} value={fmtMoney(r.expTotal)} color="text-accent-600" big />
                  <MoneyLine label={t("Paiements employés")} value={fmtMoney(r.workerTotal)} color="text-slate-500" />
                </div>
              </div>
            </DrillCard>

            <DrillCard icon={Landmark} title={t("Caisse par catégorie")} onClick={() => setModal("caisse")}>
              <div className="space-y-1.5">
                {Object.entries(r.caisseByCat).slice(0, 5).map(([k, v]) => (
                  <MoneyLine key={k} label={k} value={fmtMoney(Math.abs(v))} color={v >= 0 ? "text-emerald-600" : "text-red-500"} />
                ))}
                {Object.keys(r.caisseByCat).length === 0 && <p className="text-xs text-slate-400">{t("Aucune transaction")}</p>}
              </div>
            </DrillCard>
          </div>

          {/* ===== Debts & health ===== */}
          <SectionTitle>{t("Dettes & patrimoine")}</SectionTitle>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <DrillCard icon={UserX} title={t("Dettes clients")} tone="bg-gradient-to-br from-amber-500 to-orange-600"
              badge={<Badge color="red">{fmtMoney(r.clientDebtTotal)}</Badge>} onClick={() => setModal("clientDebts")}>
              <div className="space-y-1.5">
                {r.clientDebts.slice(0, 5).map((c, i) => <MoneyLine key={i} label={`${c.name}${c.phone ? ` · ${c.phone}` : ""}`} value={fmtMoney(c.rest)} color="text-red-500" />)}
                {r.clientDebts.length === 0 && <p className="text-xs text-emerald-600">{t("Aucune dette client")}</p>}
              </div>
            </DrillCard>

            <DrillCard icon={Truck} title={t("Dettes fournisseurs")} tone="bg-gradient-to-br from-fuchsia-500 to-purple-600"
              badge={<Badge color="red">{fmtMoney(r.supplierDebtTotal)}</Badge>} onClick={() => setModal("supplierDebts")}>
              <div className="space-y-1.5">
                {r.supplierDebts.slice(0, 5).map((s, i) => <MoneyLine key={i} label={s.name} value={fmtMoney(s.rest)} color="text-red-500" />)}
                {r.supplierDebts.length === 0 && <p className="text-xs text-emerald-600">{t("Aucune dette fournisseur")}</p>}
              </div>
            </DrillCard>

            <DrillCard icon={HardHat} title={t("Paiements employés")} badge={<Badge>{r.workerPays.length}</Badge>} onClick={() => setModal("workers")}>
              <div className="space-y-1.5">
                {r.workerPays.slice(0, 5).map((p) => <MoneyLine key={p.id} label={`${p.worker} · ${fmtDate(p.date, lang)}`} value={fmtMoney(p.amount)} />)}
                {r.workerPays.length === 0 && <p className="text-xs text-slate-400">{t("Aucun paiement")}</p>}
                <div className="border-t border-primary-100 pt-2">
                  <MoneyLine label={t("Total")} value={fmtMoney(r.workerTotal)} big />
                </div>
              </div>
            </DrillCard>

            <DrillCard icon={Boxes} title={t("Valeur du stock")} tone="bg-gradient-to-br from-slate-500 to-slate-700"
              badge={<Badge>{db.products.length}</Badge>} onClick={() => setModal("stock")}>
              <div className="space-y-1.5">
                <MoneyLine label={t("Valeur du stock (achat)")} value={fmtMoney(r.stockValue)} big />
                <MoneyLine label={t("Produits en stock faible")} value={r.lowStock.length} color="text-accent-600" />
                <div className="border-t border-primary-100 pt-2">
                  <MoneyLine label={t("Manquants d'inventaire")} value={fmtMoney(r.invLoss)} color="text-red-500" />
                  <MoneyLine label={t("Surplus d'inventaire")} value={fmtMoney(r.invGain)} color="text-emerald-600" />
                </div>
              </div>
            </DrillCard>
          </div>
        </motion.div>
      )}

      {/* ===================== Calculation drill-down modals ===================== */}
      {r && (
        <>
          <CalcModal open={modal === "ca"} onClose={() => setModal(null)} icon={Wallet}
            title={t("Chiffre d'affaires")} subtitle={t("Comment le chiffre d'affaires se compose")}>
            <Formula
              lines={[
                { op: "+", label: t("Produits — réparations (vendu)"), value: fmtMoney(r.repairPartsRevenue), color: "text-emerald-600" },
                { op: "+", label: t("Main d'œuvre (services)"), value: fmtMoney(r.servicesRevenue), color: "text-emerald-600" },
                { op: "+", label: t("Produits — vente directe (vendu)"), value: fmtMoney(r.posRevenue), color: "text-emerald-600" },
              ]}
              result={{ label: t("Chiffre d'affaires facturé"), value: fmtMoney(r.salesTotal), color: "text-primary-900" }}
            />
            <div className="mt-4">
              <Formula
                lines={[
                  { op: "+", label: t("Encaissé — réparations"), value: fmtMoney(r.repairsPaid), color: "text-emerald-600" },
                  { op: "+", label: t("Encaissé — vente directe"), value: fmtMoney(r.posPaid), color: "text-emerald-600" },
                ]}
                result={{ label: t("Chiffre d'affaires encaissé"), value: fmtMoney(r.salesPaid), color: "text-emerald-600" }}
              />
            </div>
            <p className="mt-3 text-[11px] leading-snug text-slate-400">
              {t("Le « facturé » est la valeur totale des ventes et réparations. L'« encaissé » est ce que les clients ont réellement payé sur la période.")}
            </p>
          </CalcModal>

          <CalcModal open={modal === "margin"} onClose={() => setModal(null)} icon={Percent}
            title={t("Marge sur produits")} subtitle={t("Prix de vente encaissé moins prix d'achat des mêmes articles")}>
            <Formula
              lines={[
                { op: "+", label: `${t("Produits — réparations")} (${t("vendu")})`, value: fmtMoney(r.repairPartsRevenue), color: "text-emerald-600" },
                { op: "+", label: `${t("Produits — vente directe")} (${t("vendu")})`, value: fmtMoney(r.posRevenue), color: "text-emerald-600" },
                { op: "−", label: t("Coût d'achat total"), value: fmtMoney(r.productsCost), color: "text-rose-600" },
              ]}
              result={{ label: `${t("Marge brute")} (${marginPct}%)`, value: fmtMoney(r.productsMargin), color: r.productsMargin >= 0 ? "text-emerald-600" : "text-red-500" }}
            />
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-accent-600">{t("Réparations")}</p>
                <Formula lines={[
                  { op: "+", label: t("Vendu"), value: fmtMoney(r.repairPartsRevenue) },
                  { op: "−", label: t("Coût"), value: fmtMoney(r.repairPartsCost) },
                ]} result={{ label: t("Marge"), value: fmtMoney(r.repairPartsRevenue - r.repairPartsCost), color: "text-primary-700" }} />
              </div>
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-emerald-600">{t("Vente directe")}</p>
                <Formula lines={[
                  { op: "+", label: t("Vendu"), value: fmtMoney(r.posRevenue) },
                  { op: "−", label: t("Coût"), value: fmtMoney(r.posCost) },
                ]} result={{ label: t("Marge"), value: fmtMoney(r.posRevenue - r.posCost), color: "text-primary-700" }} />
              </div>
            </div>
          </CalcModal>

          <CalcModal open={modal === "repairParts"} onClose={() => setModal(null)} icon={Wrench}
            title={t("Produits vendus — réparations")} subtitle={t("Pièces posées sur les réparations, prix de vente et marge")}>
            <CalcTable columns={productCols} rows={r.repairPartRows}
              foot={[
                { value: t("Total") }, { value: r.repairPartsQty, num: true }, { value: "" },
                { value: fmtMoney(r.repairPartsRevenue), num: true, cls: "text-emerald-600" }, { value: "" },
                { value: fmtMoney(r.repairPartsCost), num: true, cls: "text-slate-500" },
                { value: fmtMoney(r.repairPartsRevenue - r.repairPartsCost), num: true, cls: "text-primary-700" },
              ]} />
          </CalcModal>

          <CalcModal open={modal === "posParts"} onClose={() => setModal(null)} icon={Tag}
            title={t("Produits vendus — vente directe")} subtitle={t("Articles vendus au comptoir (point de vente), prix et marge")}>
            <CalcTable columns={productCols} rows={r.posPartRows}
              foot={[
                { value: t("Total") }, { value: r.posPartRows.reduce((s, x) => s + x.qty, 0), num: true }, { value: "" },
                { value: fmtMoney(r.posRevenue), num: true, cls: "text-emerald-600" }, { value: "" },
                { value: fmtMoney(r.posCost), num: true, cls: "text-slate-500" },
                { value: fmtMoney(r.posRevenue - r.posCost), num: true, cls: "text-primary-700" },
              ]} />
            {r.posDiscount > 0 && <p className="mt-3 text-[12px] text-accent-600">{t("Réductions accordées")} : {fmtMoney(r.posDiscount)}</p>}
          </CalcModal>

          <CalcModal open={modal === "services"} onClose={() => setModal(null)} icon={HardHat}
            title={t("Services & main d'œuvre")} subtitle={t("Prestations facturées sur les réparations — revenu de main d'œuvre")}>
            <CalcTable
              columns={[
                { label: t("Service"), render: (s) => <span className="font-semibold text-primary-900">{s.name}</span> },
                { label: t("Fois"), num: true, render: (s) => s.count },
                { label: t("PU moyen"), num: true, render: (s) => fmtMoney(s.count ? s.revenue / s.count : 0) },
                { label: t("Revenu"), num: true, render: (s) => fmtMoney(s.revenue), cls: () => "font-semibold text-sky-600" },
              ]}
              rows={r.serviceRows}
              foot={[
                { value: t("Total main d'œuvre") }, { value: r.servicesCount, num: true }, { value: "" },
                { value: fmtMoney(r.servicesRevenue), num: true, cls: "text-sky-600" },
              ]}
            />
            <p className="mt-3 text-[11px] leading-snug text-slate-400">
              {t("La main d'œuvre n'a pas de coût d'achat : son revenu est entièrement de la marge.")}
            </p>
          </CalcModal>

          <CalcModal open={modal === "profit"} onClose={() => setModal(null)} icon={TrendingUp}
            title={t("Résultat net (caisse)")} subtitle={t("Ce que la caisse a réellement gagné sur la période")}>
            <Formula
              lines={[
                { op: "+", label: t("Encaissé (ventes & réparations)"), value: fmtMoney(r.salesPaid), color: "text-emerald-600" },
                { op: "−", label: t("Achats payés"), value: fmtMoney(r.purchPaid), color: "text-rose-600" },
                { op: "−", label: t("Dépenses"), value: fmtMoney(r.expTotal), color: "text-rose-600" },
                { op: "−", label: t("Paiements employés"), value: fmtMoney(r.workerTotal), color: "text-rose-600" },
              ]}
              result={{ label: t("Résultat net"), value: fmtMoney(r.gain), color: r.gain >= 0 ? "text-emerald-600" : "text-red-500" }}
            />
            <div className="mt-4 rounded-xl bg-primary-50/60 p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-primary-600">{t("Pour rappel — marge commerciale")}</p>
              <Formula lines={[
                { op: "+", label: t("Marge sur produits"), value: fmtMoney(r.productsMargin), color: "text-emerald-600" },
                { op: "+", label: t("Main d'œuvre (services)"), value: fmtMoney(r.servicesRevenue), color: "text-emerald-600" },
              ]} result={{ label: t("Marge commerciale totale"), value: fmtMoney(r.productsMargin + r.servicesRevenue), color: "text-primary-700" }} />
            </div>
          </CalcModal>

          <CalcModal open={modal === "repairs"} onClose={() => setModal(null)} icon={Wallet}
            title={t("Réparations & RDV")} subtitle={t("Détail des réparations de la période")}>
            <CalcTable
              columns={[
                { label: t("Client"), render: (x) => <span className="font-semibold text-primary-900">{clientNameOf(db, x.clientId, t)}</span> },
                { label: t("Date"), render: (x) => fmtDate(x.dateIn, lang) },
                { label: t("Statut"), render: (x) => t(x.status === "finalized" ? "Finalisé" : x.status === "canceled" ? "Annulé" : "En attente") },
                { label: t("Total"), num: true, render: (x) => fmtMoney(x.total) },
                { label: t("Payé"), num: true, render: (x) => fmtMoney(paidOf(x.payments)), cls: () => "text-emerald-600" },
                { label: t("Reste"), num: true, render: (x) => fmtMoney(Math.max(0, Number(x.total) - paidOf(x.payments))), cls: (x) => (Number(x.total) - paidOf(x.payments)) > 0 ? "text-red-500" : "text-slate-400" },
              ]}
              rows={[...r.active, ...r.canceled]}
              foot={[
                { value: t("Total") }, { value: "" }, { value: "" },
                { value: fmtMoney(r.repairsTotal), num: true },
                { value: fmtMoney(r.repairsPaid), num: true, cls: "text-emerald-600" }, { value: "" },
              ]}
            />
          </CalcModal>

          <CalcModal open={modal === "purchases"} onClose={() => setModal(null)} icon={ShoppingCart}
            title={t("Achats de la période")} subtitle={t("Approvisionnements et leurs règlements")}>
            <CalcTable
              columns={[
                { label: t("Référence"), render: (a) => <span className="font-semibold text-primary-900">{a.ref}</span> },
                { label: t("Fournisseur"), render: (a) => db.suppliers.find((s) => s.id === a.supplierId)?.name || "—" },
                { label: t("Date"), render: (a) => fmtDate(a.date, lang) },
                { label: t("Total"), num: true, render: (a) => fmtMoney(a.total) },
                { label: t("Payé"), num: true, render: (a) => fmtMoney(paidOf(a.payments)), cls: () => "text-emerald-600" },
              ]}
              rows={r.purchases}
              foot={[
                { value: t("Total") }, { value: "" }, { value: "" },
                { value: fmtMoney(r.purchTotal), num: true },
                { value: fmtMoney(r.purchPaid), num: true, cls: "text-emerald-600" },
              ]}
            />
          </CalcModal>

          <CalcModal open={modal === "expenses"} onClose={() => setModal(null)} icon={Receipt}
            title={t("Dépenses")} subtitle={t("Dépenses par catégorie et paiements employés")}>
            <CalcTable
              columns={[
                { label: t("Catégorie"), render: (x) => <span className="font-semibold text-primary-900">{x[0]}</span> },
                { label: t("Montant"), num: true, render: (x) => fmtMoney(x[1]), cls: () => "text-accent-600" },
              ]}
              rows={Object.entries(r.expByCat)}
              foot={[{ value: t("Total dépenses") }, { value: fmtMoney(r.expTotal), num: true, cls: "text-accent-600" }]}
            />
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">{t("Paiements employés")}</p>
              <CalcTable
                columns={[
                  { label: t("Employé"), render: (p) => <span className="font-semibold text-primary-900">{p.worker}</span> },
                  { label: t("Date"), render: (p) => fmtDate(p.date, lang) },
                  { label: t("Montant"), num: true, render: (p) => fmtMoney(p.amount) },
                ]}
                rows={r.workerPays}
                foot={[{ value: t("Total") }, { value: "" }, { value: fmtMoney(r.workerTotal), num: true }]}
              />
            </div>
          </CalcModal>

          <CalcModal open={modal === "caisse"} onClose={() => setModal(null)} icon={Landmark}
            title={t("Caisse par catégorie")} subtitle={t("Dépôts et retraits manuels de la période")}>
            <CalcTable
              columns={[
                { label: t("Catégorie"), render: (x) => <span className="font-semibold text-primary-900">{x[0]}</span> },
                { label: t("Montant net"), num: true, render: (x) => fmtMoney(Math.abs(x[1])), cls: (x) => x[1] >= 0 ? "text-emerald-600" : "text-red-500" },
              ]}
              rows={Object.entries(r.caisseByCat)}
            />
          </CalcModal>

          <CalcModal open={modal === "clientDebts"} onClose={() => setModal(null)} icon={UserX}
            title={t("Dettes clients")} subtitle={t("Montants restant dus par les clients (tous confondus)")}>
            <CalcTable
              columns={[
                { label: t("Client"), render: (c) => <span className="font-semibold text-primary-900">{c.name}</span> },
                { label: t("Téléphone"), render: (c) => c.phone || "—" },
                { label: t("Reste dû"), num: true, render: (c) => fmtMoney(c.rest), cls: () => "font-semibold text-red-500" },
              ]}
              rows={r.clientDebts}
              foot={[{ value: t("Total") }, { value: "" }, { value: fmtMoney(r.clientDebtTotal), num: true, cls: "text-red-500" }]}
            />
          </CalcModal>

          <CalcModal open={modal === "supplierDebts"} onClose={() => setModal(null)} icon={Truck}
            title={t("Dettes fournisseurs")} subtitle={t("Montants restant à payer aux fournisseurs")}>
            <CalcTable
              columns={[
                { label: t("Fournisseur"), render: (s) => <span className="font-semibold text-primary-900">{s.name}</span> },
                { label: t("Reste à payer"), num: true, render: (s) => fmtMoney(s.rest), cls: () => "font-semibold text-red-500" },
              ]}
              rows={r.supplierDebts}
              foot={[{ value: t("Total") }, { value: fmtMoney(r.supplierDebtTotal), num: true, cls: "text-red-500" }]}
            />
          </CalcModal>

          <CalcModal open={modal === "workers"} onClose={() => setModal(null)} icon={HardHat}
            title={t("Paiements employés")} subtitle={t("Salaires et avances versés sur la période")}>
            <CalcTable
              columns={[
                { label: t("Employé"), render: (p) => <span className="font-semibold text-primary-900">{p.worker}</span> },
                { label: t("Date"), render: (p) => fmtDate(p.date, lang) },
                { label: t("Montant"), num: true, render: (p) => fmtMoney(p.amount) },
              ]}
              rows={r.workerPays}
              foot={[{ value: t("Total") }, { value: "" }, { value: fmtMoney(r.workerTotal), num: true }]}
            />
          </CalcModal>

          <CalcModal open={modal === "stock"} onClose={() => setModal(null)} icon={Boxes}
            title={t("Valeur du stock")} subtitle={t("Valeur d'achat du stock et produits à réapprovisionner")}>
            <Formula
              lines={[
                { label: t("Valeur du stock (achat)"), value: fmtMoney(r.stockValue) },
                { op: "+", label: t("Surplus d'inventaire"), value: fmtMoney(r.invGain), color: "text-emerald-600" },
                { op: "−", label: t("Manquants d'inventaire"), value: fmtMoney(r.invLoss), color: "text-rose-600" },
              ]}
              result={{ label: t("Impact net inventaire"), value: fmtMoney(r.invGain - r.invLoss), color: "text-primary-700" }}
            />
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-accent-600">{t("Produits en stock faible")} ({r.lowStock.length})</p>
              <CalcTable
                columns={[
                  { label: t("Produit"), render: (p) => <span className="font-semibold text-primary-900">{p.name}</span> },
                  { label: t("Stock / Min"), num: true, render: (p) => `${p.qtyCurrent} / ${p.minQty}`, cls: (p) => Number(p.qtyCurrent) <= 0 ? "text-red-500" : "text-accent-600" },
                ]}
                rows={r.lowStock}
              />
            </div>
          </CalcModal>
        </>
      )}
    </div>
  );
}
