import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  TrendingUp, TrendingDown, Sparkles, Wallet, Receipt, UserX, Truck, Boxes,
  Users, Trophy, Ban, AlertTriangle, PieChart, Percent, CalendarClock, HardHat,
  Wrench, Tag, ShoppingCart, ArrowDownCircle,
} from "lucide-react";
import { useApp } from "../context";
import {
  fmtMoney, fmtDate, todayISO, toISODate, dayOffset, inRange, paidOf,
  saleAmounts, repairAmounts, productPrice, repairItemPrice, clientNameOf,
} from "../store";
import {
  PageHeader, Seg, Badge, MoneyLine, Input, Field, Empty,
  listStagger, itemRise, CountUp,
} from "../components/ui";
import {
  Kpi, CalcModal, CalcTable, Formula, SectionTitle, RankBar,
} from "../components/drill";
import { PayMethodBreakdown, clientPaymentsOf, methodStats } from "../components/PayMethods";

// The analysis periods the user reasons in.
const RANGES = {
  today: () => ({ from: todayISO(), to: todayISO() }),
  week: () => ({ from: dayOffset(-7), to: todayISO() }),
  month: () => ({ from: dayOffset(-30), to: todayISO() }),
  year: () => ({ from: dayOffset(-365), to: todayISO() }),
};

// A card that opens a drill-down modal (clickable) or is static.
function Panel({ icon: Icon, title, extra, children, tone = "grad-primary", onClick }) {
  return (
    <motion.div variants={itemRise} onClick={onClick}
      whileHover={onClick ? { y: -2 } : undefined}
      className={`card p-5 ${onClick ? "cursor-pointer transition-shadow hover:shadow-lift" : ""}`}>
      <div className="mb-4 flex items-center gap-2">
        <div className={`rounded-lg ${tone} p-1.5 text-white`}><Icon size={14} /></div>
        <h3 className="text-sm font-bold text-primary-900">{title}</h3>
        {extra && <span className="ms-auto">{extra}</span>}
      </div>
      {children}
    </motion.div>
  );
}

export default function Analytics() {
  const { db, t, lang } = useApp();
  const [preset, setPreset] = useState("month");
  const [period, setPeriod] = useState({ from: dayOffset(-30), to: todayISO() });
  const [modal, setModal] = useState(null);

  const range = preset === "period" ? period : RANGES[preset]();

  const a = useMemo(() => {
    const within = (iso) => inRange(iso, range.from, range.to);

    // ---- the two revenue streams ----
    const sales = (db.sales || []).filter((s) => within(s.date));
    const repairs = db.repairs.filter((r) => r.status !== "canceled" && within(r.dateIn));
    const repairsAll = db.repairs.filter((r) => within(r.dateIn));
    const canceledRepairs = repairsAll.filter((r) => r.status === "canceled");

    const salesTotal = sales.reduce((s, x) => s + saleAmounts(x).total, 0);
    const repairsTotal = repairs.reduce((s, r) => s + (Number(r.total) || 0), 0);

    const salesCashed = (db.sales || [])
      .flatMap((s) => s.payments || []).filter((p) => within(p.date))
      .reduce((s, p) => s + Number(p.amount), 0);
    const repairsCashed = db.repairs.filter((r) => r.status !== "canceled")
      .flatMap((r) => r.payments || []).filter((p) => within(p.date))
      .reduce((s, p) => s + Number(p.amount), 0);

    // ---- outgoings ----
    const purchases = db.purchases.filter((p) => within(p.date));
    const purchasesTotal = purchases.reduce((s, p) => s + (Number(p.total) || 0), 0);
    const purchasesPaid = db.purchases.flatMap((p) => p.payments || [])
      .filter((p) => within(p.date)).reduce((s, p) => s + Number(p.amount), 0);
    const expenses = db.expenses.filter((e) => within(e.date));
    const expensesTotal = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const expByCat = {};
    expenses.forEach((e) => {
      const name = db.expenseCategories.find((c) => c.id === e.categoryId)?.name || "—";
      expByCat[name] = (expByCat[name] || 0) + Number(e.amount);
    });
    const workerPays = db.workers.flatMap((w) => (w.payments || [])
      .filter((p) => within(p.date)).map((p) => ({ ...p, worker: w.fullName })));
    const wagesTotal = workerPays.reduce((s, p) => s + Number(p.amount), 0);

    const cashedIn = salesCashed + repairsCashed;
    const cashedOut = purchasesPaid + expensesTotal + wagesTotal;
    const profit = cashedIn - cashedOut;

    // ---- product movement (POS lines + parts used on repairs), split ----
    const moved = new Map(); // productId -> { qty, revenue, cost, sales, repairs, salesRev, repairsRev }
    const bump = (productId, qty, unit, source) => {
      const p = db.products.find((x) => x.id === productId);
      const row = moved.get(productId) || {
        id: productId, name: p?.name || t("Produit supprimé"),
        brand: p?.brand || "", qty: 0, revenue: 0, cost: 0,
        sales: 0, repairs: 0, salesRev: 0, repairsRev: 0,
      };
      row.qty += qty;
      row.revenue += unit * qty;
      row.cost += (Number(p?.purchasePrice) || 0) * qty;
      row[source] += qty;
      row[source === "sales" ? "salesRev" : "repairsRev"] += unit * qty;
      moved.set(productId, row);
    };
    sales.forEach((s) => (s.items || []).forEach((it) =>
      bump(it.productId, Number(it.qty) || 0, Number(it.price) || 0, "sales")));
    repairs.forEach((r) => (r.products || []).forEach((it) => {
      const p = db.products.find((x) => x.id === it.productId);
      bump(it.productId, Number(it.qty) || 0, repairItemPrice(it, p), "repairs");
    }));

    const productRows = [...moved.values()]
      .map((r) => ({ ...r, margin: r.revenue - r.cost, unitSale: r.qty ? r.revenue / r.qty : 0, unitCost: r.qty ? r.cost / r.qty : 0 }));
    const topProducts = [...productRows].sort((x, y) => y.revenue - x.revenue);
    const weakProducts = [...productRows].sort((x, y) => x.revenue - y.revenue);
    const deadProducts = db.products.filter((p) => !moved.has(p.id));

    // ---- service movement (main d'œuvre) ----
    const svcMap = new Map();
    repairs.forEach((r) => (r.services || []).forEach((it) => {
      let name, price, key;
      if (it.serviceId) {
        const sv = db.services.find((x) => x.id === it.serviceId);
        if (!sv) return;
        name = sv.name; price = Number(sv.price) || 0; key = sv.id;
      } else { name = it.name || t("Service"); price = Number(it.price) || 0; key = `custom-${name}`; }
      const row = svcMap.get(key) || { id: key, name, count: 0, revenue: 0 };
      row.count += 1; row.revenue += price;
      svcMap.set(key, row);
    }));
    const serviceRows = [...svcMap.values()]
      .map((s) => ({ ...s, avg: s.count ? s.revenue / s.count : 0 }))
      .sort((x, y) => y.revenue - x.revenue);
    const topServices = serviceRows;
    const weakServices = [...serviceRows].sort((x, y) => x.revenue - y.revenue);
    const unusedServices = db.services.filter((s) => !svcMap.has(s.id));

    // ---- debts ----
    const clientDebts = db.clients.map((c) => {
      const fromRepairs = db.repairs
        .filter((r) => r.clientId === c.id && r.status !== "canceled")
        .reduce((s, r) => s + Math.max(0, Number(r.total) - paidOf(r.payments)), 0);
      const fromSales = (db.sales || [])
        .filter((s) => s.clientId === c.id)
        .reduce((s, x) => s + saleAmounts(x).rest, 0);
      return { id: c.id, name: c.name, phone: c.phone, rest: fromRepairs + fromSales };
    }).filter((x) => x.rest > 0).sort((x, y) => y.rest - x.rest);

    const supplierDebts = db.suppliers.map((s) => ({
      name: s.name,
      rest: db.purchases.filter((p) => p.supplierId === s.id)
        .reduce((sum, p) => sum + Math.max(0, Number(p.total) - paidOf(p.payments)), 0),
    })).filter((x) => x.rest > 0).sort((x, y) => y.rest - x.rest);

    // ---- best clients ----
    const clientMap = new Map();
    const credit = (clientId, amount, kind) => {
      const key = clientId || "__walkin";
      const row = clientMap.get(key) || {
        key, name: clientId ? clientNameOf(db, clientId, t) : t("Client de passage"),
        amount: 0, count: 0, sales: 0, repairs: 0,
      };
      row.amount += amount; row.count += 1; row[kind] += 1;
      clientMap.set(key, row);
    };
    sales.forEach((s) => credit(s.clientId, saleAmounts(s).total, "sales"));
    repairs.forEach((r) => credit(r.clientId, Number(r.total) || 0, "repairs"));
    const topClients = [...clientMap.values()].sort((x, y) => y.amount - x.amount);

    // ---- stock health ----
    const stockValue = db.products.reduce((s, p) => s + (Number(p.qtyCurrent) || 0) * (Number(p.purchasePrice) || 0), 0);
    const stockRetail = db.products.reduce((s, p) => s + (Number(p.qtyCurrent) || 0) * productPrice(p), 0);
    const lowStock = db.products.filter((p) => (Number(p.qtyCurrent) || 0) <= (Number(p.minQty) || 0))
      .sort((x, y) => Number(x.qtyCurrent) - Number(y.qtyCurrent));
    const outOfStock = db.products.filter((p) => (Number(p.qtyCurrent) || 0) <= 0);
    const soon = dayOffset(30);
    const expiring = db.products
      .filter((p) => p.trackExpiration && p.expiration && p.expiration <= soon)
      .sort((x, y) => (x.expiration || "").localeCompare(y.expiration || ""));

    // ---- margin & mix ----
    const soldMargin = productRows.reduce((s, r) => s + r.margin, 0);
    const productsCost = productRows.reduce((s, r) => s + r.cost, 0);
    const servicesRevenue = serviceRows.reduce((s, r) => s + r.revenue, 0);
    const servicesCount = serviceRows.reduce((s, r) => s + r.count, 0);
    const productsRevenue = productRows.reduce((s, r) => s + r.revenue, 0);
    const repairsPartsRevenue = productRows.reduce((s, r) => s + r.repairsRev, 0);
    const posPartsRevenue = productRows.reduce((s, r) => s + r.salesRev, 0);
    const mixTotal = servicesRevenue + productsRevenue;

    const repairCount = repairs.length;
    const avgSale = sales.length ? salesTotal / sales.length : 0;
    const avgRepair = repairCount ? repairsTotal / repairCount : 0;
    const soldQty = productRows.reduce((s, r) => s + r.qty, 0);

    // ---- espèces / TPE ----
    const allPays = clientPaymentsOf(db, t);
    const methodPays = allPays.filter((p) => within(p.date));
    const byMethod = methodStats(methodPays);
    const dayMethod = new Map();   // iso -> { cash, tpe }
    for (const p of allPays) {
      const k = String(p.date || "").slice(0, 10);
      const row = dayMethod.get(k) || { cash: 0, tpe: 0 };
      row[p.method] += p.amount;
      dayMethod.set(k, row);
    }

    // ---- daily revenue curve ----
    const days = [];
    const start = new Date(range.from || dayOffset(-30));
    const end = new Date(range.to || todayISO());
    if (Number.isNaN(start.getTime())) start.setTime(new Date(dayOffset(-30)).getTime());
    if (Number.isNaN(end.getTime())) end.setTime(new Date(todayISO()).getTime());
    const span = Math.min(31, Math.max(1, Math.round((end - start) / 86400000) + 1));
    for (let i = span - 1; i >= 0; i--) {
      const d = new Date(end);
      d.setDate(d.getDate() - i);
      const iso = toISODate(d);
      const amount =
        (db.sales || []).flatMap((s) => s.payments || []).filter((p) => p.date === iso)
          .reduce((s, p) => s + Number(p.amount), 0) +
        db.repairs.filter((r) => r.status !== "canceled")
          .flatMap((r) => r.payments || []).filter((p) => p.date === iso)
          .reduce((s, p) => s + Number(p.amount), 0);
      const split = dayMethod.get(iso) || { cash: 0, tpe: 0 };
      days.push({ iso, amount, cash: split.cash, tpe: split.tpe });
    }

    return {
      sales, repairs, canceledRepairs, salesTotal, repairsTotal, salesCashed, repairsCashed,
      purchases, purchasesTotal, purchasesPaid, expenses, expensesTotal, expByCat, workerPays, wagesTotal,
      cashedIn, cashedOut, profit,
      productRows, topProducts, weakProducts, deadProducts,
      serviceRows, topServices, weakServices, unusedServices,
      clientDebts, supplierDebts, topClients,
      stockValue, stockRetail, lowStock, outOfStock, expiring,
      soldMargin, productsCost, servicesRevenue, servicesCount, productsRevenue,
      repairsPartsRevenue, posPartsRevenue, mixTotal,
      avgSale, avgRepair, soldQty, days, methodPays, byMethod,
      clientDebtTotal: clientDebts.reduce((s, x) => s + x.rest, 0),
      supplierDebtTotal: supplierDebts.reduce((s, x) => s + x.rest, 0),
    };
  }, [db, range.from, range.to, t]);

  const maxDay = Math.max(1, ...a.days.map((d) => d.amount));
  const revenue = a.salesTotal + a.repairsTotal;
  const marginPct = a.productsRevenue > 0 ? Math.round((a.soldMargin / a.productsRevenue) * 100) : 0;
  const commercialMargin = a.soldMargin + a.servicesRevenue;

  // Product columns reused across modals
  const productCols = [
    { label: t("Produit"), render: (p) => (
      <div><span className="font-semibold text-primary-900">{p.name}</span>{p.brand && <span className="ms-1 text-xs text-slate-400">· {p.brand}</span>}</div>
    ) },
    { label: t("Qté"), num: true, render: (p) => p.qty },
    { label: t("POS / Rép."), num: true, render: (p) => `${p.sales} / ${p.repairs}` },
    { label: t("Total vente"), num: true, render: (p) => fmtMoney(p.revenue), cls: () => "font-semibold text-emerald-600" },
    { label: t("Coût"), num: true, render: (p) => fmtMoney(p.cost), cls: () => "text-slate-500" },
    { label: t("Marge"), num: true, render: (p) => fmtMoney(p.margin), cls: (p) => p.margin >= 0 ? "font-semibold text-primary-700" : "font-semibold text-red-500" },
  ];

  return (
    <div>
      <PageHeader title={t("Analyse")}
        subtitle={t("Analyse approfondie : ce qui marche, ce qui bloque, et où part chaque dinar")} />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Seg value={preset} onChange={setPreset} options={[
          { value: "today", label: t("Aujourd'hui") },
          { value: "week", label: t("7 derniers jours") },
          { value: "month", label: t("Ce mois") },
          { value: "year", label: t("Cette année") },
          { value: "period", label: t("Période") },
        ]} />
        {preset === "period" && (
          <div className="flex items-end gap-2">
            <Field label={t("Date de début")}>
              <Input type="date" value={period.from} className="input w-40"
                onChange={(e) => setPeriod({ ...period, from: e.target.value })} />
            </Field>
            <Field label={t("Date de fin")}>
              <Input type="date" value={period.to} className="input w-40"
                onChange={(e) => setPeriod({ ...period, to: e.target.value })} />
            </Field>
          </div>
        )}
        <span className="ms-auto text-xs text-slate-400">
          {fmtDate(range.from, lang)} → {fmtDate(range.to, lang)}
        </span>
      </div>

      <motion.div variants={listStagger} initial="hidden" animate="show" className="space-y-6">
        {/* ===== headline ===== */}
        <SectionTitle>{t("Vue d'ensemble")}</SectionTitle>
        <motion.div variants={itemRise} className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <Kpi icon={Wallet} label={t("Chiffre d'affaires")} value={<CountUp value={revenue} format={fmtMoney} />}
            grad="grad-primary" sub={`${a.sales.length} ${t("ventes")} · ${a.repairs.length} ${t("réparations")}`}
            onClick={() => setModal("ca")} />
          <Kpi icon={ArrowDownCircle} label={t("Encaissé")} value={<CountUp value={a.cashedIn} format={fmtMoney} />}
            grad="bg-gradient-to-br from-emerald-500 to-teal-600" onClick={() => setModal("cashed")} />
          <Kpi icon={Percent} label={t("Marge produits")} value={<CountUp value={a.soldMargin} format={fmtMoney} />}
            grad="bg-gradient-to-br from-violet-500 to-fuchsia-600" sub={`${marginPct}% ${t("de marge")}`}
            onClick={() => setModal("margin")} />
          <Kpi icon={Wrench} label={t("Main d'œuvre")} value={<CountUp value={a.servicesRevenue} format={fmtMoney} />}
            grad="bg-gradient-to-br from-sky-500 to-blue-600" sub={`${a.servicesCount} ${t("prestations")}`}
            onClick={() => setModal("services")} />
          <Kpi icon={TrendingUp} label={t("Gains (bénéfice)")} value={<CountUp value={a.profit} format={fmtMoney} />}
            grad={a.profit >= 0 ? "bg-gradient-to-br from-emerald-500 to-green-600" : "bg-gradient-to-br from-rose-500 to-red-600"}
            onClick={() => setModal("profit")} />
          <Kpi icon={UserX} label={t("Dettes clients")} value={<CountUp value={a.clientDebtTotal} format={fmtMoney} />}
            grad="bg-gradient-to-br from-amber-500 to-orange-600" onClick={() => setModal("clientDebts")} />
        </motion.div>

        {/* ===== revenue curve ===== */}
        <Panel icon={TrendingUp} title={t("Encaissements de la période")}
          extra={<Badge color="green">{fmtMoney(a.cashedIn)}</Badge>}>
          <div className="mb-3 flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />{t("Espèces")} · {fmtMoney(a.byMethod.cash.total)}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />{t("TPE")} · {fmtMoney(a.byMethod.tpe.total)}</span>
          </div>
          <div className="flex h-40 items-end gap-1.5 overflow-x-auto">
            {a.days.map((d, i) => (
              <div key={d.iso} className="flex min-w-[18px] flex-1 flex-col items-center gap-1.5"
                title={`${fmtDate(d.iso, lang)} — ${fmtMoney(d.amount)} (${t("Espèces")} ${fmtMoney(d.cash)} · ${t("TPE")} ${fmtMoney(d.tpe)})`}>
                <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(3, (d.amount / maxDay) * 120)}px` }}
                  transition={{ delay: i * 0.015, type: "spring", stiffness: 200, damping: 22 }}
                  className={`flex w-full flex-col-reverse overflow-hidden rounded-t-md ${d.amount > 0 ? "" : "bg-primary-100"}`}>
                  {d.amount > 0 && (
                    <>
                      <div className="w-full bg-emerald-500" style={{ height: `${(d.cash / d.amount) * 100}%` }} />
                      <div className="w-full bg-sky-500" style={{ height: `${(d.tpe / d.amount) * 100}%` }} />
                    </>
                  )}
                </motion.div>
                <span className="text-[9px] text-slate-400">{d.iso.slice(8)}</span>
              </div>
            ))}
          </div>
        </Panel>

        {/* ===== espèces / TPE ===== */}
        <SectionTitle>{t("Espèces & TPE")}</SectionTitle>
        <PayMethodBreakdown payments={a.methodPays} />

        {/* ===== revenue mix (clickable) ===== */}
        <SectionTitle>{t("D'où vient l'argent")}</SectionTitle>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <Panel icon={Wrench} title={t("Produits — réparations")} tone="grad-accent"
            extra={<Badge color="orange">{fmtMoney(a.repairsPartsRevenue)}</Badge>} onClick={() => setModal("repairParts")}>
            <div className="space-y-1.5">
              <MoneyLine label={t("Chiffre d'affaires")} value={fmtMoney(a.repairsPartsRevenue)} color="text-emerald-600" />
              <MoneyLine label={`${t("Pièces posées")}`} value={a.productRows.reduce((s, r) => s + r.repairs, 0)} color="text-slate-500" />
              <p className="pt-1 text-[11px] text-slate-400">{t("Cliquez pour le détail pièce par pièce")}</p>
            </div>
          </Panel>
          <Panel icon={Tag} title={t("Produits — vente directe")} tone="bg-gradient-to-br from-emerald-500 to-teal-600"
            extra={<Badge color="green">{fmtMoney(a.posPartsRevenue)}</Badge>} onClick={() => setModal("posParts")}>
            <div className="space-y-1.5">
              <MoneyLine label={t("Chiffre d'affaires")} value={fmtMoney(a.posPartsRevenue)} color="text-emerald-600" />
              <MoneyLine label={t("Articles vendus")} value={a.productRows.reduce((s, r) => s + r.sales, 0)} color="text-slate-500" />
              <p className="pt-1 text-[11px] text-slate-400">{t("Cliquez pour le détail article par article")}</p>
            </div>
          </Panel>
          <Panel icon={HardHat} title={t("Services & main d'œuvre")} tone="bg-gradient-to-br from-sky-500 to-blue-600"
            extra={<Badge color="blue">{a.serviceRows.length}</Badge>} onClick={() => setModal("services")}>
            <div className="space-y-1.5">
              {a.serviceRows.slice(0, 3).map((s) => <MoneyLine key={s.id} label={`${s.name} · ${s.count}×`} value={fmtMoney(s.revenue)} />)}
              {a.serviceRows.length === 0 && <p className="text-xs text-slate-400">{t("Aucun service sur la période")}</p>}
              <div className="border-t border-primary-100 pt-2">
                <MoneyLine label={t("Total main d'œuvre")} value={fmtMoney(a.servicesRevenue)} color="text-sky-600" big />
              </div>
            </div>
          </Panel>
        </div>

        {/* ===== product performance ===== */}
        <SectionTitle>{t("Performance des produits & services")}</SectionTitle>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <Panel icon={Trophy} title={t("Produits qui se vendent le mieux")}
            extra={<Badge color="green">{a.topProducts.length}</Badge>} onClick={() => setModal("topProducts")}>
            {a.topProducts.length === 0
              ? <p className="text-xs text-slate-400">{t("Aucun mouvement sur la période")}</p>
              : a.topProducts.slice(0, 8).map((p) => (
                <RankBar key={p.id} label={p.name} value={p.revenue} max={a.topProducts[0].revenue} fmt={fmtMoney}
                  sub={`${p.qty} ${t("vendus")} · ${t("marge")} ${fmtMoney(p.margin)} · ${p.sales} ${t("POS")} / ${p.repairs} ${t("réparation(s)")}`} />
              ))}
          </Panel>

          <Panel icon={TrendingDown} tone="bg-gradient-to-br from-rose-500 to-red-600"
            title={t("Produits qui se vendent le moins")} onClick={() => setModal("weakProducts")}>
            {a.weakProducts.length === 0
              ? <p className="text-xs text-slate-400">{t("Aucun mouvement sur la période")}</p>
              : a.weakProducts.slice(0, 8).map((p) => (
                <RankBar key={p.id} label={p.name} value={p.revenue} max={a.topProducts[0]?.revenue || 1} fmt={fmtMoney}
                  color="bg-gradient-to-r from-rose-400 to-red-500" sub={`${p.qty} ${t("vendus")} · ${t("marge")} ${fmtMoney(p.margin)}`} />
              ))}
          </Panel>

          <Panel icon={Sparkles} title={t("Services les plus demandés")}
            extra={<Badge color="green">{fmtMoney(a.servicesRevenue)}</Badge>} onClick={() => setModal("services")}>
            {a.topServices.length === 0
              ? <p className="text-xs text-slate-400">{t("Aucun service sur la période")}</p>
              : a.topServices.slice(0, 8).map((s) => (
                <RankBar key={s.id} label={s.name} value={s.revenue} max={a.topServices[0].revenue} fmt={fmtMoney}
                  sub={`${s.count} ${t("fois")} · ${t("PU moyen")} ${fmtMoney(s.avg)}`} />
              ))}
          </Panel>

          <Panel icon={Ban} tone="bg-gradient-to-br from-slate-500 to-slate-700"
            title={t("Jamais utilisés sur la période")} onClick={() => setModal("dead")}>
            <div className="space-y-3">
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">{t("Services")} ({a.unusedServices.length})</p>
                <div className="flex flex-wrap gap-1.5">
                  {a.unusedServices.length === 0 && <p className="text-xs text-emerald-600">{t("Tous les services ont été vendus")}</p>}
                  {a.unusedServices.slice(0, 10).map((s) => (
                    <span key={s.id} className="rounded-lg bg-slate-100 px-2 py-1 text-[11.5px] font-medium text-slate-600">{s.name}</span>
                  ))}
                </div>
              </div>
              <div className="border-t border-primary-50 pt-3">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">{t("Produits")} ({a.deadProducts.length})</p>
                <div className="flex flex-wrap gap-1.5">
                  {a.deadProducts.length === 0 && <p className="text-xs text-emerald-600">{t("Tous les produits ont bougé")}</p>}
                  {a.deadProducts.slice(0, 10).map((p) => (
                    <span key={p.id} className="rounded-lg bg-slate-100 px-2 py-1 text-[11.5px] font-medium text-slate-600">
                      {p.name} <span className="text-slate-400">· {p.qtyCurrent}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* ===== money detail ===== */}
        <SectionTitle>{t("Marge, mix & dépenses")}</SectionTitle>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <Panel icon={PieChart} title={t("Répartition du chiffre d'affaires")} onClick={() => setModal("mix")}>
            <div className="space-y-2">
              <MoneyLine label={`${t("Ventes comptoir")} (${a.sales.length})`} value={fmtMoney(a.salesTotal)} />
              <MoneyLine label={`${t("Réparations")} (${a.repairs.length})`} value={fmtMoney(a.repairsTotal)} />
              <div className="my-2 flex h-2.5 w-full overflow-hidden rounded-full bg-primary-50">
                <div className="grad-primary h-full" style={{ width: `${revenue ? (a.salesTotal / revenue) * 100 : 0}%` }} />
                <div className="grad-accent h-full" style={{ width: `${revenue ? (a.repairsTotal / revenue) * 100 : 0}%` }} />
              </div>
              <div className="border-t border-primary-100 pt-2">
                <MoneyLine label={t("Pièces & produits")} value={fmtMoney(a.productsRevenue)} />
                <MoneyLine label={t("Main d'œuvre (services)")} value={fmtMoney(a.servicesRevenue)} />
                <MoneyLine label={t("Panier moyen (vente)")} value={fmtMoney(a.avgSale)} />
                <MoneyLine label={t("Ticket moyen (réparation)")} value={fmtMoney(a.avgRepair)} />
              </div>
            </div>
          </Panel>

          <Panel icon={Percent} title={t("Marge sur produits vendus")}
            extra={<Badge color={marginPct >= 0 ? "green" : "red"}>{marginPct}%</Badge>} onClick={() => setModal("margin")}>
            <div className="space-y-1.5">
              <MoneyLine label={t("Vendu (prix de vente)")} value={fmtMoney(a.productsRevenue)} />
              <MoneyLine label={t("Coût d'achat")} value={fmtMoney(a.productsCost)} color="text-slate-500" />
              <div className="border-t border-primary-100 pt-2">
                <MoneyLine label={t("Marge brute")} value={fmtMoney(a.soldMargin)}
                  color={a.soldMargin >= 0 ? "text-emerald-600" : "text-red-500"} big />
                <MoneyLine label={t("+ Main d'œuvre")} value={fmtMoney(a.servicesRevenue)} color="text-sky-600" />
                <MoneyLine label={t("Marge commerciale totale")} value={fmtMoney(commercialMargin)} color="text-primary-700" />
              </div>
            </div>
          </Panel>

          <Panel icon={Wallet} tone="bg-gradient-to-br from-rose-500 to-red-600" title={t("Où part l'argent")}
            onClick={() => setModal("spend")}>
            <div className="space-y-1.5">
              <MoneyLine label={`${t("Achats de la période")} (${a.purchases.length})`} value={fmtMoney(a.purchasesPaid)} />
              <MoneyLine label={`${t("Dépenses")} (${a.expenses.length})`} value={fmtMoney(a.expensesTotal)} />
              <MoneyLine label={t("Paiements employés")} value={fmtMoney(a.wagesTotal)} />
              <div className="border-t border-primary-100 pt-2">
                <MoneyLine label={t("Total décaissé")} value={fmtMoney(a.cashedOut)} color="text-red-500" big />
                <MoneyLine label={t("Engagé (achats facturés)")} value={fmtMoney(a.purchasesTotal)} color="text-slate-500" />
              </div>
            </div>
          </Panel>
        </div>

        {/* ===== clients & suppliers ===== */}
        <SectionTitle>{t("Clients & fournisseurs")}</SectionTitle>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <Panel icon={Users} title={t("Meilleurs clients")} onClick={() => setModal("topClients")}>
            {a.topClients.length === 0
              ? <p className="text-xs text-slate-400">{t("Aucun client sur la période")}</p>
              : a.topClients.slice(0, 7).map((c) => (
                <RankBar key={c.key} label={c.name} value={c.amount} max={a.topClients[0].amount} fmt={fmtMoney}
                  sub={`${c.count} ${t("opération(s)")} · ${c.sales} ${t("POS")} / ${c.repairs} ${t("réparation(s)")}`} />
              ))}
          </Panel>

          <Panel icon={UserX} tone="bg-gradient-to-br from-amber-500 to-orange-600"
            title={t("Dettes clients")} extra={<Badge color="red">{fmtMoney(a.clientDebtTotal)}</Badge>} onClick={() => setModal("clientDebts")}>
            <div className="max-h-64 space-y-1 overflow-y-auto pe-1">
              {a.clientDebts.length === 0 && <p className="text-xs text-emerald-600">{t("Aucune dette client")}</p>}
              {a.clientDebts.slice(0, 10).map((c) => (
                <MoneyLine key={c.id} label={`${c.name}${c.phone ? ` · ${c.phone}` : ""}`} value={fmtMoney(c.rest)} color="text-red-500" />
              ))}
            </div>
          </Panel>

          <Panel icon={Truck} tone="bg-gradient-to-br from-fuchsia-500 to-purple-600"
            title={t("Dettes fournisseurs")} extra={<Badge color="red">{fmtMoney(a.supplierDebtTotal)}</Badge>} onClick={() => setModal("supplierDebts")}>
            <div className="max-h-64 space-y-1 overflow-y-auto pe-1">
              {a.supplierDebts.length === 0 && <p className="text-xs text-emerald-600">{t("Aucune dette fournisseur")}</p>}
              {a.supplierDebts.slice(0, 10).map((s, i) => (
                <MoneyLine key={i} label={s.name} value={fmtMoney(s.rest)} color="text-red-500" />
              ))}
            </div>
          </Panel>
        </div>

        {/* ===== stock health & alerts ===== */}
        <SectionTitle>{t("Stock & alertes")}</SectionTitle>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <Panel icon={Boxes} title={t("Santé du stock")} onClick={() => setModal("stock")}>
            <div className="space-y-1.5">
              <MoneyLine label={t("Valeur du stock (achat)")} value={fmtMoney(a.stockValue)} big />
              <MoneyLine label={t("Valeur du stock (vente)")} value={fmtMoney(a.stockRetail)} color="text-emerald-600" />
              <MoneyLine label={t("Marge potentielle")} value={fmtMoney(a.stockRetail - a.stockValue)} color="text-primary-600" />
              <div className="mt-2 grid grid-cols-3 gap-2 border-t border-primary-100 pt-3 text-center">
                <div><p className="font-mono text-lg font-bold text-primary-900">{db.products.length}</p><p className="text-[10px] text-slate-400">{t("Produits")}</p></div>
                <div><p className="font-mono text-lg font-bold text-accent-600">{a.lowStock.length}</p><p className="text-[10px] text-slate-400">{t("Stock faible")}</p></div>
                <div><p className="font-mono text-lg font-bold text-red-500">{a.outOfStock.length}</p><p className="text-[10px] text-slate-400">{t("Rupture")}</p></div>
              </div>
            </div>
          </Panel>

          <Panel icon={AlertTriangle} tone="bg-gradient-to-br from-amber-500 to-orange-600"
            title={t("À réapprovisionner")} extra={<Badge color="orange">{a.lowStock.length}</Badge>} onClick={() => setModal("lowStock")}>
            <div className="max-h-64 space-y-1 overflow-y-auto pe-1">
              {a.lowStock.length === 0 && <p className="text-xs text-emerald-600">{t("Aucune alerte")}</p>}
              {a.lowStock.slice(0, 10).map((p) => (
                <MoneyLine key={p.id} label={p.name} value={`${p.qtyCurrent} / ${p.minQty}`}
                  color={Number(p.qtyCurrent) <= 0 ? "text-red-500" : "text-accent-600"} />
              ))}
            </div>
          </Panel>

          <Panel icon={CalendarClock} tone="bg-gradient-to-br from-sky-500 to-blue-600"
            title={t("Expirations proches")} extra={<Badge color="blue">{a.expiring.length}</Badge>} onClick={() => setModal("expiring")}>
            <div className="max-h-64 space-y-1 overflow-y-auto pe-1">
              {a.expiring.length === 0 && <p className="text-xs text-emerald-600">{t("Aucune expiration dans les 30 jours")}</p>}
              {a.expiring.slice(0, 10).map((p) => (
                <MoneyLine key={p.id} label={p.name} value={fmtDate(p.expiration, lang)}
                  color={p.expiration <= todayISO() ? "text-red-500" : "text-sky-600"} />
              ))}
            </div>
          </Panel>
        </div>

        {/* ===== flows ===== */}
        <SectionTitle>{t("Ventes & achats")}</SectionTitle>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <Panel icon={Receipt} title={t("Ventes de la période")} extra={<Badge>{a.sales.length}</Badge>} onClick={() => setModal("salesList")}>
            <div className="max-h-72 space-y-1 overflow-y-auto pe-1">
              {a.sales.length === 0 && <p className="text-xs text-slate-400">{t("Aucune vente pour le moment")}</p>}
              {a.sales.slice(0, 12).map((s) => {
                const { total, rest } = saleAmounts(s);
                return <MoneyLine key={s.id} label={`${s.ref} · ${clientNameOf(db, s.clientId, t)}`}
                  value={`${fmtMoney(total)}${rest > 0 ? ` (−${fmtMoney(rest)})` : ""}`} color={rest > 0 ? "text-red-500" : "text-emerald-600"} />;
              })}
            </div>
          </Panel>

          <Panel icon={HardHat} tone="grad-accent" title={t("Réparations de la période")}
            extra={<Badge color="orange">{a.repairs.length}</Badge>} onClick={() => setModal("repairsList")}>
            <div className="max-h-72 space-y-1 overflow-y-auto pe-1">
              {a.repairs.length === 0 && <p className="text-xs text-slate-400">{t("Aucun résultat")}</p>}
              {a.repairs.slice(0, 12).map((rp) => {
                const { total, rest } = repairAmounts(rp);
                return <MoneyLine key={rp.id} label={`${clientNameOf(db, rp.clientId, t)} · ${fmtDate(rp.dateIn, lang)}`}
                  value={`${fmtMoney(total)}${rest > 0 ? ` (−${fmtMoney(rest)})` : ""}`} color={rest > 0 ? "text-red-500" : "text-emerald-600"} />;
              })}
            </div>
          </Panel>

          <Panel icon={ShoppingCart} tone="bg-gradient-to-br from-sky-500 to-blue-600"
            title={t("Achats de la période")} extra={<Badge color="blue">{a.purchases.length}</Badge>} onClick={() => setModal("purchasesList")}>
            <div className="max-h-72 space-y-1 overflow-y-auto pe-1">
              {a.purchases.length === 0 && <p className="text-xs text-slate-400">{t("Aucun achat")}</p>}
              {a.purchases.slice(0, 12).map((p) => (
                <MoneyLine key={p.id} label={`${p.ref} · ${db.suppliers.find((s) => s.id === p.supplierId)?.name || "—"}`}
                  value={fmtMoney(p.total)} color={paidOf(p.payments) >= Number(p.total) ? "text-emerald-600" : "text-slate-700"} />
              ))}
            </div>
          </Panel>
        </div>

        {revenue === 0 && a.cashedOut === 0 && <Empty text={t("Aucune activité sur cette période")} />}
      </motion.div>

      {/* ===================== Drill-down modals ===================== */}
      <CalcModal open={modal === "ca"} onClose={() => setModal(null)} icon={Wallet}
        title={t("Chiffre d'affaires")} subtitle={t("Comment le chiffre d'affaires se compose")}>
        <Formula lines={[
          { op: "+", label: `${t("Produits — réparations")} (${t("vendu")})`, value: fmtMoney(a.repairsPartsRevenue), color: "text-emerald-600" },
          { op: "+", label: t("Main d'œuvre (services)"), value: fmtMoney(a.servicesRevenue), color: "text-emerald-600" },
          { op: "+", label: `${t("Produits — vente directe")} (${t("vendu")})`, value: fmtMoney(a.posPartsRevenue), color: "text-emerald-600" },
        ]} result={{ label: t("Chiffre d'affaires facturé"), value: fmtMoney(revenue) }} />
        <p className="mt-3 text-[11px] text-slate-400">{t("Ventes comptoir")}: {fmtMoney(a.salesTotal)} · {t("Réparations")}: {fmtMoney(a.repairsTotal)}</p>
      </CalcModal>

      <CalcModal open={modal === "cashed"} onClose={() => setModal(null)} icon={ArrowDownCircle}
        tone="bg-gradient-to-br from-emerald-500 to-teal-600"
        title={t("Encaissé")} subtitle={t("Ce que les clients ont réellement payé sur la période")}>
        <Formula lines={[
          { op: "+", label: t("Encaissé — vente directe"), value: fmtMoney(a.salesCashed), color: "text-emerald-600" },
          { op: "+", label: t("Encaissé — réparations"), value: fmtMoney(a.repairsCashed), color: "text-emerald-600" },
        ]} result={{ label: t("Total encaissé"), value: fmtMoney(a.cashedIn), color: "text-emerald-600" }} />
        <div className="mt-4">
          <Formula lines={[
            { op: "+", label: t("Encaissé en espèces"), value: fmtMoney(a.byMethod.cash.total), color: "text-emerald-600" },
            { op: "+", label: t("Encaissé par TPE"), value: fmtMoney(a.byMethod.tpe.total), color: "text-sky-600" },
          ]} result={{ label: t("Total encaissé"), value: fmtMoney(a.byMethod.total), color: "text-emerald-600" }} />
        </div>
      </CalcModal>

      <CalcModal open={modal === "margin"} onClose={() => setModal(null)} icon={Percent}
        tone="bg-gradient-to-br from-violet-500 to-fuchsia-600"
        title={t("Marge sur produits")} subtitle={t("Prix de vente encaissé moins prix d'achat des mêmes articles")}>
        <Formula lines={[
          { op: "+", label: t("Vendu (prix de vente)"), value: fmtMoney(a.productsRevenue), color: "text-emerald-600" },
          { op: "−", label: t("Coût d'achat total"), value: fmtMoney(a.productsCost), color: "text-rose-600" },
        ]} result={{ label: `${t("Marge brute")} (${marginPct}%)`, value: fmtMoney(a.soldMargin), color: a.soldMargin >= 0 ? "text-emerald-600" : "text-red-500" }} />
        <div className="mt-4">
          <Formula lines={[
            { op: "+", label: t("Marge brute"), value: fmtMoney(a.soldMargin), color: "text-emerald-600" },
            { op: "+", label: t("Main d'œuvre (services)"), value: fmtMoney(a.servicesRevenue), color: "text-emerald-600" },
          ]} result={{ label: t("Marge commerciale totale"), value: fmtMoney(commercialMargin), color: "text-primary-700" }} />
        </div>
      </CalcModal>

      <CalcModal open={modal === "services"} onClose={() => setModal(null)} icon={HardHat}
        tone="bg-gradient-to-br from-sky-500 to-blue-600"
        title={t("Services & main d'œuvre")} subtitle={t("Prestations facturées sur les réparations — recettes de main d'œuvre")}>
        <CalcTable
          columns={[
            { label: t("Service"), render: (s) => <span className="font-semibold text-primary-900">{s.name}</span> },
            { label: t("Fois"), num: true, render: (s) => s.count },
            { label: t("PU moyen"), num: true, render: (s) => fmtMoney(s.avg) },
            { label: t("Recette"), num: true, render: (s) => fmtMoney(s.revenue), cls: () => "font-semibold text-sky-600" },
          ]}
          rows={a.serviceRows}
          foot={[{ value: t("Total main d'œuvre") }, { value: a.servicesCount, num: true }, { value: "" }, { value: fmtMoney(a.servicesRevenue), num: true, cls: "text-sky-600" }]}
        />
        <p className="mt-3 text-[11px] leading-snug text-slate-400">{t("La main d'œuvre n'a pas de coût d'achat : sa recette est entièrement de la marge.")}</p>
      </CalcModal>

      <CalcModal open={modal === "profit"} onClose={() => setModal(null)} icon={TrendingUp}
        tone={a.profit >= 0 ? "bg-gradient-to-br from-emerald-500 to-green-600" : "bg-gradient-to-br from-rose-500 to-red-600"}
        title={t("Gains (bénéfice)")} subtitle={t("Ce que la caisse a réellement gagné sur la période")}>
        <Formula lines={[
          { op: "+", label: t("Encaissé (ventes & réparations)"), value: fmtMoney(a.cashedIn), color: "text-emerald-600" },
          { op: "−", label: t("Achats payés"), value: fmtMoney(a.purchasesPaid), color: "text-rose-600" },
          { op: "−", label: t("Dépenses"), value: fmtMoney(a.expensesTotal), color: "text-rose-600" },
          { op: "−", label: t("Paiements employés"), value: fmtMoney(a.wagesTotal), color: "text-rose-600" },
        ]} result={{ label: t("Gains (bénéfice)"), value: fmtMoney(a.profit), color: a.profit >= 0 ? "text-emerald-600" : "text-red-500" }} />
      </CalcModal>

      <CalcModal open={modal === "repairParts"} onClose={() => setModal(null)} icon={Wrench} tone="grad-accent"
        title={t("Produits — réparations")} subtitle={t("Pièces posées sur les réparations, prix de vente et marge")}>
        <CalcTable columns={productCols} rows={[...a.productRows].filter((p) => p.repairs > 0).sort((x, y) => y.repairsRev - x.repairsRev)} />
      </CalcModal>

      <CalcModal open={modal === "posParts"} onClose={() => setModal(null)} icon={Tag} tone="bg-gradient-to-br from-emerald-500 to-teal-600"
        title={t("Produits — vente directe")} subtitle={t("Articles vendus au comptoir, prix et marge")}>
        <CalcTable columns={productCols} rows={[...a.productRows].filter((p) => p.sales > 0).sort((x, y) => y.salesRev - x.salesRev)} />
      </CalcModal>

      <CalcModal open={modal === "topProducts"} onClose={() => setModal(null)} icon={Trophy}
        title={t("Produits qui se vendent le mieux")} subtitle={t("Classement par chiffre d'affaires, avec marge et répartition")}>
        <CalcTable columns={productCols} rows={a.topProducts}
          foot={[{ value: t("Total") }, { value: a.soldQty, num: true }, { value: "" },
            { value: fmtMoney(a.productsRevenue), num: true, cls: "text-emerald-600" },
            { value: fmtMoney(a.productsCost), num: true, cls: "text-slate-500" },
            { value: fmtMoney(a.soldMargin), num: true, cls: "text-primary-700" }]} />
      </CalcModal>

      <CalcModal open={modal === "weakProducts"} onClose={() => setModal(null)} icon={TrendingDown}
        tone="bg-gradient-to-br from-rose-500 to-red-600"
        title={t("Produits qui se vendent le moins")} subtitle={t("Les plus faibles d'abord — à animer ou déstocker")}>
        <CalcTable columns={productCols} rows={a.weakProducts} />
      </CalcModal>

      <CalcModal open={modal === "dead"} onClose={() => setModal(null)} icon={Ban}
        tone="bg-gradient-to-br from-slate-500 to-slate-700"
        title={t("Jamais utilisés sur la période")} subtitle={t("Produits et services sans aucun mouvement")}>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">{t("Produits")} ({a.deadProducts.length})</p>
        <CalcTable columns={[
          { label: t("Produit"), render: (p) => <span className="font-semibold text-primary-900">{p.name}</span> },
          { label: t("Stock actuel"), num: true, render: (p) => p.qtyCurrent },
          { label: t("Valeur (achat)"), num: true, render: (p) => fmtMoney(Number(p.qtyCurrent) * Number(p.purchasePrice)), cls: () => "text-slate-500" },
        ]} rows={a.deadProducts} />
        <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-slate-400">{t("Services")} ({a.unusedServices.length})</p>
        <CalcTable columns={[
          { label: t("Service"), render: (s) => <span className="font-semibold text-primary-900">{s.name}</span> },
          { label: t("Prix"), num: true, render: (s) => fmtMoney(s.price) },
        ]} rows={a.unusedServices} />
      </CalcModal>

      <CalcModal open={modal === "mix"} onClose={() => setModal(null)} icon={PieChart}
        title={t("Répartition du chiffre d'affaires")} subtitle={t("Par canal et par nature")}>
        <Formula lines={[
          { op: "+", label: `${t("Ventes comptoir")} (${a.sales.length})`, value: fmtMoney(a.salesTotal) },
          { op: "+", label: `${t("Réparations")} (${a.repairs.length})`, value: fmtMoney(a.repairsTotal) },
        ]} result={{ label: t("Chiffre d'affaires facturé"), value: fmtMoney(revenue) }} />
        <div className="mt-4">
          <Formula lines={[
            { op: "+", label: t("Pièces & produits"), value: fmtMoney(a.productsRevenue) },
            { op: "+", label: t("Main d'œuvre (services)"), value: fmtMoney(a.servicesRevenue) },
          ]} result={{ label: t("Total"), value: fmtMoney(a.mixTotal) }} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-primary-50/60 p-3 text-center">
            <p className="font-mono text-lg font-bold text-primary-900">{fmtMoney(a.avgSale)}</p>
            <p className="text-[11px] text-slate-500">{t("Panier moyen (vente)")}</p>
          </div>
          <div className="rounded-xl bg-accent-50/60 p-3 text-center">
            <p className="font-mono text-lg font-bold text-accent-700">{fmtMoney(a.avgRepair)}</p>
            <p className="text-[11px] text-slate-500">{t("Ticket moyen (réparation)")}</p>
          </div>
        </div>
      </CalcModal>

      <CalcModal open={modal === "spend"} onClose={() => setModal(null)} icon={Wallet}
        tone="bg-gradient-to-br from-rose-500 to-red-600"
        title={t("Où part l'argent")} subtitle={t("Décaissements de la période par nature")}>
        <Formula lines={[
          { op: "+", label: t("Achats payés"), value: fmtMoney(a.purchasesPaid), color: "text-rose-600" },
          { op: "+", label: t("Dépenses"), value: fmtMoney(a.expensesTotal), color: "text-rose-600" },
          { op: "+", label: t("Paiements employés"), value: fmtMoney(a.wagesTotal), color: "text-rose-600" },
        ]} result={{ label: t("Total décaissé"), value: fmtMoney(a.cashedOut), color: "text-red-500" }} />
        <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-slate-400">{t("Dépenses par catégorie")}</p>
        <CalcTable columns={[
          { label: t("Catégorie"), render: (x) => <span className="font-semibold text-primary-900">{x[0]}</span> },
          { label: t("Montant"), num: true, render: (x) => fmtMoney(x[1]), cls: () => "text-accent-600" },
        ]} rows={Object.entries(a.expByCat)}
          foot={[{ value: t("Total dépenses") }, { value: fmtMoney(a.expensesTotal), num: true, cls: "text-accent-600" }]} />
      </CalcModal>

      <CalcModal open={modal === "topClients"} onClose={() => setModal(null)} icon={Users}
        title={t("Meilleurs clients")} subtitle={t("Classement par chiffre d'affaires sur la période")}>
        <CalcTable columns={[
          { label: t("Client"), render: (c) => <span className="font-semibold text-primary-900">{c.name}</span> },
          { label: t("Opérations"), num: true, render: (c) => c.count },
          { label: t("POS / Rép."), num: true, render: (c) => `${c.sales} / ${c.repairs}` },
          { label: t("Chiffre d'affaires"), num: true, render: (c) => fmtMoney(c.amount), cls: () => "font-semibold text-emerald-600" },
        ]} rows={a.topClients} />
      </CalcModal>

      <CalcModal open={modal === "clientDebts"} onClose={() => setModal(null)} icon={UserX}
        tone="bg-gradient-to-br from-amber-500 to-orange-600"
        title={t("Dettes clients")} subtitle={t("Montants restant dus par les clients (tous confondus)")}>
        <CalcTable columns={[
          { label: t("Client"), render: (c) => <span className="font-semibold text-primary-900">{c.name}</span> },
          { label: t("Téléphone"), render: (c) => c.phone || "—" },
          { label: t("Reste dû"), num: true, render: (c) => fmtMoney(c.rest), cls: () => "font-semibold text-red-500" },
        ]} rows={a.clientDebts}
          foot={[{ value: t("Total") }, { value: "" }, { value: fmtMoney(a.clientDebtTotal), num: true, cls: "text-red-500" }]} />
      </CalcModal>

      <CalcModal open={modal === "supplierDebts"} onClose={() => setModal(null)} icon={Truck}
        tone="bg-gradient-to-br from-fuchsia-500 to-purple-600"
        title={t("Dettes fournisseurs")} subtitle={t("Montants restant à payer aux fournisseurs")}>
        <CalcTable columns={[
          { label: t("Fournisseur"), render: (s) => <span className="font-semibold text-primary-900">{s.name}</span> },
          { label: t("Reste à payer"), num: true, render: (s) => fmtMoney(s.rest), cls: () => "font-semibold text-red-500" },
        ]} rows={a.supplierDebts}
          foot={[{ value: t("Total") }, { value: fmtMoney(a.supplierDebtTotal), num: true, cls: "text-red-500" }]} />
      </CalcModal>

      <CalcModal open={modal === "stock"} onClose={() => setModal(null)} icon={Boxes}
        title={t("Santé du stock")} subtitle={t("Valeur d'achat, valeur de vente et marge potentielle")}>
        <Formula lines={[
          { op: "+", label: t("Valeur du stock (vente)"), value: fmtMoney(a.stockRetail), color: "text-emerald-600" },
          { op: "−", label: t("Valeur du stock (achat)"), value: fmtMoney(a.stockValue), color: "text-rose-600" },
        ]} result={{ label: t("Marge potentielle"), value: fmtMoney(a.stockRetail - a.stockValue), color: "text-primary-700" }} />
        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-primary-50/60 p-3"><p className="font-mono text-lg font-bold text-primary-900">{db.products.length}</p><p className="text-[11px] text-slate-500">{t("Produits")}</p></div>
          <div className="rounded-xl bg-accent-50/60 p-3"><p className="font-mono text-lg font-bold text-accent-700">{a.lowStock.length}</p><p className="text-[11px] text-slate-500">{t("Stock faible")}</p></div>
          <div className="rounded-xl bg-red-50 p-3"><p className="font-mono text-lg font-bold text-red-500">{a.outOfStock.length}</p><p className="text-[11px] text-slate-500">{t("Rupture")}</p></div>
        </div>
      </CalcModal>

      <CalcModal open={modal === "lowStock"} onClose={() => setModal(null)} icon={AlertTriangle}
        tone="bg-gradient-to-br from-amber-500 to-orange-600"
        title={t("À réapprovisionner")} subtitle={t("Produits au niveau d'alerte ou en rupture")}>
        <CalcTable columns={[
          { label: t("Produit"), render: (p) => <span className="font-semibold text-primary-900">{p.name}</span> },
          { label: t("Stock / Min"), num: true, render: (p) => `${p.qtyCurrent} / ${p.minQty}`, cls: (p) => Number(p.qtyCurrent) <= 0 ? "text-red-500" : "text-accent-600" },
          { label: t("Valeur (achat)"), num: true, render: (p) => fmtMoney(Number(p.qtyCurrent) * Number(p.purchasePrice)), cls: () => "text-slate-500" },
        ]} rows={a.lowStock} />
      </CalcModal>

      <CalcModal open={modal === "expiring"} onClose={() => setModal(null)} icon={CalendarClock}
        tone="bg-gradient-to-br from-sky-500 to-blue-600"
        title={t("Expirations proches")} subtitle={t("Produits expirés ou expirant dans les 30 jours")}>
        <CalcTable columns={[
          { label: t("Produit"), render: (p) => <span className="font-semibold text-primary-900">{p.name}</span> },
          { label: t("Expiration"), render: (p) => fmtDate(p.expiration, lang), cls: (p) => p.expiration <= todayISO() ? "text-red-500" : "text-sky-600" },
          { label: t("Stock actuel"), num: true, render: (p) => p.qtyCurrent },
        ]} rows={a.expiring} />
      </CalcModal>

      <CalcModal open={modal === "salesList"} onClose={() => setModal(null)} icon={Receipt}
        title={t("Ventes de la période")} subtitle={t("Détail des ventes comptoir")}>
        <CalcTable columns={[
          { label: t("Référence"), render: (s) => <span className="font-semibold text-primary-900">{s.ref}</span> },
          { label: t("Client"), render: (s) => clientNameOf(db, s.clientId, t) },
          { label: t("Date"), render: (s) => fmtDate(s.date, lang) },
          { label: t("Total"), num: true, render: (s) => fmtMoney(saleAmounts(s).total) },
          { label: t("Reste"), num: true, render: (s) => fmtMoney(saleAmounts(s).rest), cls: (s) => saleAmounts(s).rest > 0 ? "text-red-500" : "text-slate-400" },
        ]} rows={a.sales}
          foot={[{ value: t("Total") }, { value: "" }, { value: "" }, { value: fmtMoney(a.salesTotal), num: true }, { value: "" }]} />
      </CalcModal>

      <CalcModal open={modal === "repairsList"} onClose={() => setModal(null)} icon={HardHat} tone="grad-accent"
        title={t("Réparations de la période")} subtitle={t("Détail des réparations & RDV")}>
        <CalcTable columns={[
          { label: t("Client"), render: (rp) => <span className="font-semibold text-primary-900">{clientNameOf(db, rp.clientId, t)}</span> },
          { label: t("Date"), render: (rp) => fmtDate(rp.dateIn, lang) },
          { label: t("Statut"), render: (rp) => t(rp.status === "finalized" ? "Finalisé" : "En attente") },
          { label: t("Total"), num: true, render: (rp) => fmtMoney(rp.total) },
          { label: t("Payé"), num: true, render: (rp) => fmtMoney(paidOf(rp.payments)), cls: () => "text-emerald-600" },
          { label: t("Reste"), num: true, render: (rp) => fmtMoney(Math.max(0, Number(rp.total) - paidOf(rp.payments))), cls: (rp) => (Number(rp.total) - paidOf(rp.payments)) > 0 ? "text-red-500" : "text-slate-400" },
        ]} rows={a.repairs}
          foot={[{ value: t("Total") }, { value: "" }, { value: "" }, { value: fmtMoney(a.repairsTotal), num: true }, { value: fmtMoney(a.repairsCashed), num: true, cls: "text-emerald-600" }, { value: "" }]} />
      </CalcModal>

      <CalcModal open={modal === "purchasesList"} onClose={() => setModal(null)} icon={ShoppingCart}
        tone="bg-gradient-to-br from-sky-500 to-blue-600"
        title={t("Achats de la période")} subtitle={t("Approvisionnements et leurs règlements")}>
        <CalcTable columns={[
          { label: t("Référence"), render: (p) => <span className="font-semibold text-primary-900">{p.ref}</span> },
          { label: t("Fournisseur"), render: (p) => db.suppliers.find((s) => s.id === p.supplierId)?.name || "—" },
          { label: t("Date"), render: (p) => fmtDate(p.date, lang) },
          { label: t("Total"), num: true, render: (p) => fmtMoney(p.total) },
          { label: t("Payé"), num: true, render: (p) => fmtMoney(paidOf(p.payments)), cls: () => "text-emerald-600" },
        ]} rows={a.purchases}
          foot={[{ value: t("Total") }, { value: "" }, { value: "" }, { value: fmtMoney(a.purchasesTotal), num: true }, { value: fmtMoney(a.purchasesPaid), num: true, cls: "text-emerald-600" }]} />
      </CalcModal>
    </div>
  );
}
