import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus, ArrowDownCircle, ArrowUpCircle, Landmark, Wallet, Receipt,
  Wrench, Tag, HardHat, ChevronRight, X, PieChart, Scale,
} from "lucide-react";
import { useApp } from "../context";
import {
  uid, todayISO, fmtMoney, fmtDate, presetRange, inRange, clientNameOf,
  repairItemPrice, saleAmounts, methodOf,
} from "../store";
import {
  Btn, Modal, Field, Input, Textarea, Select, PageHeader, Seg,
  Badge, MoneyLine, CountUp, listStagger, itemRise, MethodBadge,
} from "../components/ui";
import { PayMethodBreakdown, clientPaymentsOf, methodStats } from "../components/PayMethods";

/* ---------- Transaction form ---------- */
function TransactionForm({ onClose }) {
  const { db, update, t } = useApp();
  const [form, setForm] = useState({ type: "deposit", amount: "", date: todayISO(), description: "", categoryId: "" });
  const [newCat, setNewCat] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const addCategory = () => {
    if (!newCat?.trim()) return;
    const c = { id: uid(), name: newCat.trim() };
    update((d) => d.caisseCategories.push(c));
    setForm((f) => ({ ...f, categoryId: c.id }));
    setNewCat(null);
  };

  const save = () => {
    if (!Number(form.amount)) return;
    update((d) => d.caisse.unshift({ id: uid(), ...form, amount: Number(form.amount) }));
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={t("Nouvelle transaction")} width="max-w-md"
      footer={<><Btn variant="ghost" onClick={onClose}>{t("Annuler")}</Btn><Btn onClick={save}>{t("Enregistrer")}</Btn></>}>
      <div className="space-y-4">
        <Field label={t("Type")}>
          <div className="grid grid-cols-2 gap-2">
            {[["deposit", t("Dépôt"), ArrowDownCircle, "text-emerald-600 border-emerald-300 bg-emerald-50"],
              ["withdraw", t("Retrait"), ArrowUpCircle, "text-red-500 border-red-300 bg-red-50"]].map(([v, label, Icon, cls]) => (
              <button key={v} onClick={() => setForm((f) => ({ ...f, type: v }))}
                className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 text-sm font-bold transition-all cursor-pointer ${
                  form.type === v ? cls : "border-primary-100 text-slate-400 hover:border-primary-300"
                }`}>
                <Icon size={17} /> {label}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Montant")} required>
            <Input type="number" min="0" value={form.amount} onChange={set("amount")} />
          </Field>
          <Field label={t("Date")} required>
            <Input type="date" value={form.date} onChange={set("date")} />
          </Field>
        </div>
        <Field label={t("Catégorie")}>
          <div className="flex gap-2">
            <div className="flex-1">
              <Select value={form.categoryId} onChange={set("categoryId")}>
                <option value="">{t("Choisir...")}</option>
                {db.caisseCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <Btn variant="soft" icon={Plus} type="button" onClick={() => setNewCat(newCat === null ? "" : null)}>{t("Nouvelle catégorie")}</Btn>
          </div>
          {newCat !== null && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-2 flex gap-2">
              <Input placeholder={t("Nom de la catégorie")} value={newCat} onChange={(e) => setNewCat(e.target.value)} />
              <Btn type="button" onClick={addCategory}>{t("Ajouter")}</Btn>
            </motion.div>
          )}
        </Field>
        <Field label={t("Description")}>
          <Textarea value={form.description} onChange={set("description")} />
        </Field>
      </div>
    </Modal>
  );
}

/* ---------- Clickable KPI tile ---------- */
function Kpi({ icon: Icon, label, value, grad, sub, onClick, format = (v) => fmtMoney(v) }) {
  return (
    <motion.button
      type="button" variants={itemRise} onClick={onClick} disabled={!onClick}
      whileHover={onClick ? { y: -3 } : undefined} whileTap={onClick ? { scale: 0.98 } : undefined}
      className={`group relative overflow-hidden rounded-2xl ${grad} p-5 text-start text-white shadow-lift ${
        onClick ? "cursor-pointer transition-all hover:brightness-110" : "cursor-default"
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
      <p className="mt-0.5 font-mono text-[22px] font-bold leading-tight"><CountUp value={value} format={format} /></p>
      {sub && <p className="mt-1 text-[11px] opacity-75">{sub}</p>}
      <div className="pointer-events-none absolute -bottom-6 -end-6 h-24 w-24 rounded-full bg-white/10 blur-xl" />
    </motion.button>
  );
}

/* ---------- Detail modal ---------- */
function DetailModal({ open, onClose, icon: Icon, title, subtitle, children }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto p-4 sm:p-8"
          style={{ backgroundColor: "rgba(30,20,60,0.45)" }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div className="card my-auto w-full max-w-2xl overflow-hidden"
            initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }} transition={{ type: "spring", stiffness: 360, damping: 30 }}>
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

function DetailList({ rows, empty }) {
  const { t } = useApp();
  if (!rows.length) return <p className="py-6 text-center text-xs text-slate-400">{empty || t("Aucune donnée")}</p>;
  return (
    <div className="space-y-2">
      {rows.map((row, i) => (
        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-primary-50 bg-surface px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-primary-900">{row.label}</p>
            {row.sub && <p className="text-[11px] text-slate-400">{row.sub}</p>}
          </div>
          <span className={`shrink-0 font-mono text-sm font-bold ${row.color || "text-primary-900"}`}>{row.value}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- Revenue-source card (clickable) ---------- */
function SourceCard({ icon: Icon, tone, label, value, sub, onClick }) {
  return (
    <motion.button
      type="button" variants={itemRise} onClick={onClick}
      whileHover={{ y: -2 }} whileTap={{ scale: 0.99 }}
      className="group flex w-full items-center gap-3 rounded-xl border border-primary-100 bg-surface p-3.5 text-start transition-shadow hover:shadow-lift"
    >
      <div className={`rounded-xl ${tone} p-2.5 text-white shadow-lift`}><Icon size={17} /></div>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-medium text-slate-500">{label}</p>
        <p className="font-mono text-base font-bold text-primary-900">{fmtMoney(value)}</p>
        {sub && <p className="text-[11px] text-slate-400">{sub}</p>}
      </div>
      <ChevronRight size={16} className="text-primary-300 transition-transform group-hover:translate-x-0.5" />
    </motion.button>
  );
}

export default function Caisse() {
  const { db, t, lang, can } = useApp();
  const [preset, setPreset] = useState("today");
  const [period, setPeriod] = useState({ from: "", to: "" });
  const [modal, setModal] = useState(false);
  const [detail, setDetail] = useState(null);

  const range = preset === "period" ? period : presetRange(preset);

  const data = useMemo(() => {
    const within = (iso) => inRange(iso, range.from, range.to);

    // ----- Client payments landing in the till (repairs + counter sales) -----
    const repairPayments = db.repairs
      .filter((r) => r.status !== "canceled")
      .flatMap((r) => (r.payments || []).map((p) => ({
        ...p, clientName: clientNameOf(db, r.clientId, t),
        source: r.type === "appointment" ? "Rendez-vous" : "Réparation",
      })));
    const salePayments = (db.sales || []).flatMap((s) => (s.payments || []).map((p) => ({
      ...p, clientName: clientNameOf(db, s.clientId, t), source: "Vente", ref: s.ref,
    })));
    const clientPayments = [...repairPayments, ...salePayments];

    const pays = clientPayments.filter((p) => within(p.date)).sort((a, b) => b.date.localeCompare(a.date));
    // Espèces / TPE de la période — le TPE n'entre pas physiquement dans le
    // tiroir : il est versé sur le compte bancaire.
    const methodPays = clientPaymentsOf(db, t, range.from, range.to);
    const byMethod = methodStats(methodPays);
    const trans = db.caisse.filter((x) => within(x.date)).sort((a, b) => b.date.localeCompare(a.date));
    const exps = db.expenses.filter((e) => within(e.date)).sort((a, b) => b.date.localeCompare(a.date));

    const deposits = trans.filter((x) => x.type === "deposit");
    const withdrawals = trans.filter((x) => x.type === "withdraw");

    const repairPaysIn = repairPayments.filter((p) => within(p.date)).reduce((s, p) => s + Number(p.amount), 0);
    const salePaysIn = salePayments.filter((p) => within(p.date)).reduce((s, p) => s + Number(p.amount), 0);
    const depositsIn = deposits.reduce((s, x) => s + Number(x.amount), 0);

    const totalIn = pays.reduce((s, p) => s + Number(p.amount), 0) + depositsIn;
    const totalOut = withdrawals.reduce((s, x) => s + Number(x.amount), 0) + exps.reduce((s, e) => s + Number(e.amount), 0);

    // ----- What was SOLD on the period, split by stream (value breakdown) -----
    const makeMap = () => new Map();
    const addPart = (map, productId, qty, unitSale) => {
      const p = db.products.find((x) => x.id === productId);
      const row = map.get(productId) || { id: productId, name: p?.name || t("Produit supprimé"), qty: 0, revenue: 0, cost: 0 };
      row.qty += qty;
      row.revenue += unitSale * qty;
      row.cost += (Number(p?.purchasePrice) || 0) * qty;
      map.set(productId, row);
    };
    const repairPartsMap = makeMap();
    db.repairs.filter((r) => r.status !== "canceled" && within(r.dateIn))
      .forEach((r) => (r.products || []).forEach((it) => {
        const p = db.products.find((x) => x.id === it.productId);
        addPart(repairPartsMap, it.productId, Number(it.qty) || 0, repairItemPrice(it, p));
      }));
    const posPartsMap = makeMap();
    (db.sales || []).filter((s) => within(s.date))
      .forEach((s) => (s.items || []).forEach((it) => addPart(posPartsMap, it.productId, Number(it.qty) || 0, Number(it.price) || 0)));

    const finalize = (map) => [...map.values()]
      .map((x) => ({ ...x, margin: x.revenue - x.cost }))
      .sort((a, b) => b.revenue - a.revenue);
    const repairPartRows = finalize(repairPartsMap);
    const posPartRows = finalize(posPartsMap);

    // ----- Services / main d'œuvre sold on the period -----
    const svcMap = new Map();
    db.repairs.filter((r) => r.status !== "canceled" && within(r.dateIn))
      .forEach((r) => (r.services || []).forEach((it) => {
        let name, price, key;
        if (it.serviceId) {
          const sv = db.services.find((x) => x.id === it.serviceId);
          if (!sv) return;
          name = sv.name; price = Number(sv.price) || 0; key = it.serviceId;
        } else { name = it.name || t("Service"); price = Number(it.price) || 0; key = `custom-${name}`; }
        const row = svcMap.get(key) || { id: key, name, count: 0, revenue: 0 };
        row.count += 1; row.revenue += price;
        svcMap.set(key, row);
      }));
    const serviceRows = [...svcMap.values()].sort((a, b) => b.revenue - a.revenue);

    const sum = (rows, k) => rows.reduce((s, x) => s + x[k], 0);
    const repairPartsRevenue = sum(repairPartRows, "revenue");
    const posRevenue = sum(posPartRows, "revenue");
    const servicesRevenue = sum(serviceRows, "revenue");

    // ----- Global all-time balance -----
    const allIn = clientPayments.reduce((s, p) => s + Number(p.amount), 0)
      + db.caisse.filter((x) => x.type === "deposit").reduce((s, x) => s + Number(x.amount), 0);
    const allOut = db.caisse.filter((x) => x.type === "withdraw").reduce((s, x) => s + Number(x.amount), 0)
      + db.expenses.reduce((s, e) => s + Number(e.amount), 0)
      + db.purchases.flatMap((a) => a.payments || []).reduce((s, p) => s + Number(p.amount), 0);

    return {
      pays, trans, exps, deposits, withdrawals,
      totalIn, totalOut, net: totalIn - totalOut, balance: allIn - allOut,
      repairPaysIn, salePaysIn, depositsIn, methodPays, byMethod,
      repairPartRows, posPartRows, serviceRows,
      repairPartsRevenue, posRevenue, servicesRevenue,
    };
  }, [db, range.from, range.to, t]);

  const catName = (id) => db.caisseCategories.find((c) => c.id === id)?.name;

  return (
    <div>
      <PageHeader title={t("Caisse")} subtitle={t("Suivez vos encaissements et décaissements, à la pièce près")}
        actions={can("caisse", "create") && <Btn icon={Plus} onClick={() => setModal(true)}>{t("Nouvelle transaction")}</Btn>} />

      {/* Period filter */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Seg value={preset} onChange={setPreset} options={[
          { value: "today", label: t("Aujourd'hui") },
          { value: "week", label: t("7 derniers jours") },
          { value: "month", label: t("30 derniers jours") },
          { value: "period", label: t("Période") },
        ]} />
        <AnimatePresence>
          {preset === "period" && (
            <motion.div initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }} className="flex items-center gap-2 overflow-hidden">
              <Input type="date" value={period.from} onChange={(e) => setPeriod({ ...period, from: e.target.value })} className="input w-40" />
              <span className="text-xs text-slate-400">→</span>
              <Input type="date" value={period.to} onChange={(e) => setPeriod({ ...period, to: e.target.value })} className="input w-40" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <motion.div variants={listStagger} initial="hidden" animate="show" className="space-y-5">
        {/* KPI tiles */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi icon={ArrowDownCircle} label={t("Entrées")} value={data.totalIn}
            grad="bg-gradient-to-br from-emerald-500 to-teal-600"
            sub={t("Encaissements + dépôts")} onClick={() => setDetail("in")} />
          <Kpi icon={ArrowUpCircle} label={t("Sorties")} value={data.totalOut}
            grad="bg-gradient-to-br from-rose-500 to-red-600"
            sub={t("Retraits + dépenses")} onClick={() => setDetail("out")} />
          <Kpi icon={Scale} label={t("Solde de la période")} value={data.net}
            grad={data.net >= 0 ? "bg-gradient-to-br from-violet-500 to-fuchsia-600" : "bg-gradient-to-br from-amber-500 to-orange-600"}
            sub={t("Entrées − Sorties")} onClick={() => setDetail("net")} />
          <Kpi icon={Landmark} label={t("Solde total de la caisse")} value={data.balance}
            grad="grad-primary" sub={t("Depuis le début")} />
        </div>

        {/* Espèces / TPE */}
        <PayMethodBreakdown payments={data.methodPays} title={t("Encaissements clients — espèces & TPE")} />

        {/* Revenue source breakdown — clickable */}
        <motion.div variants={itemRise} className="card p-5">
          <div className="mb-4 flex items-center gap-2">
            <div className="rounded-lg grad-primary p-1.5 text-white"><PieChart size={14} /></div>
            <h3 className="text-sm font-bold text-primary-900">{t("Répartition des encaissements")}</h3>
            <Badge color="green" className="ms-auto">{fmtMoney(data.totalIn)}</Badge>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SourceCard icon={Wrench} tone="grad-accent" label={t("Produits — réparations")}
              value={data.repairPartsRevenue} sub={`${data.repairPartRows.length} ${t("références")}`}
              onClick={() => setDetail("repairParts")} />
            <SourceCard icon={Tag} tone="bg-gradient-to-br from-emerald-500 to-teal-600" label={t("Produits — vente directe")}
              value={data.posRevenue} sub={`${data.posPartRows.length} ${t("références")}`}
              onClick={() => setDetail("posParts")} />
            <SourceCard icon={HardHat} tone="bg-gradient-to-br from-sky-500 to-blue-600" label={t("Services & main d'œuvre")}
              value={data.servicesRevenue} sub={`${data.serviceRows.length} ${t("services")}`}
              onClick={() => setDetail("services")} />
            <SourceCard icon={ArrowDownCircle} tone="bg-gradient-to-br from-violet-500 to-fuchsia-600" label={t("Dépôts manuels")}
              value={data.depositsIn} sub={`${data.deposits.length} ${t("transactions")}`}
              onClick={() => setDetail("deposits")} />
          </div>
          <p className="mt-3 text-[11px] leading-snug text-slate-400">
            {t("La répartition montre la valeur vendue sur la période ; les encaissements clients ci-dessous sont les paiements réellement reçus.")}
          </p>
        </motion.div>

        {/* Three live lists */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          {/* Client payments */}
          <motion.div variants={itemRise} className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Wallet size={16} className="text-emerald-500" />
              <h3 className="text-sm font-bold text-primary-900">{t("Encaissements clients")}</h3>
              <Badge color="green" className="ms-auto">{data.pays.length}</Badge>
            </div>
            <div className="max-h-80 space-y-2 overflow-y-auto pe-1">
              {data.pays.length === 0 && <p className="py-6 text-center text-xs text-slate-400">{t("Aucun encaissement")}</p>}
              {data.pays.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-primary-50 bg-surface px-3.5 py-2.5">
                  <div>
                    <p className="text-[13px] font-semibold text-primary-900">{p.clientName}</p>
                    <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                      {fmtDate(p.date, lang)} · {t(p.source)}{p.ref ? ` · ${p.ref}` : ""} <MethodBadge method={methodOf(p)} />
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-emerald-600">+{fmtMoney(p.amount)}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Transactions */}
          <motion.div variants={itemRise} className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Landmark size={16} className="text-primary-500" />
              <h3 className="text-sm font-bold text-primary-900">{t("Transactions")}</h3>
              <Badge className="ms-auto">{data.trans.length}</Badge>
            </div>
            <div className="max-h-80 space-y-2 overflow-y-auto pe-1">
              {data.trans.length === 0 && <p className="py-6 text-center text-xs text-slate-400">{t("Aucune transaction")}</p>}
              {data.trans.map((x) => (
                <div key={x.id} className="flex items-center justify-between rounded-xl border border-primary-50 bg-surface px-3.5 py-2.5">
                  <div>
                    <p className="text-[13px] font-semibold text-primary-900">{x.description || t(x.type === "deposit" ? "Dépôt" : "Retrait")}</p>
                    <p className="text-[11px] text-slate-400">{fmtDate(x.date, lang)}{catName(x.categoryId) ? ` · ${catName(x.categoryId)}` : ""}</p>
                  </div>
                  <span className={`font-mono text-sm font-bold ${x.type === "deposit" ? "text-emerald-600" : "text-red-500"}`}>
                    {x.type === "deposit" ? "+" : "-"}{fmtMoney(x.amount)}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Expenses */}
          <motion.div variants={itemRise} className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Receipt size={16} className="text-accent-500" />
              <h3 className="text-sm font-bold text-primary-900">{t("Dépenses de la période")}</h3>
              <Badge color="orange" className="ms-auto">{data.exps.length}</Badge>
            </div>
            <div className="max-h-80 space-y-2 overflow-y-auto pe-1">
              {data.exps.length === 0 && <p className="py-6 text-center text-xs text-slate-400">{t("Aucune dépense")}</p>}
              {data.exps.map((e) => (
                <div key={e.id} className="flex items-center justify-between rounded-xl border border-primary-50 bg-surface px-3.5 py-2.5">
                  <div>
                    <p className="text-[13px] font-semibold text-primary-900">{e.name}</p>
                    <p className="text-[11px] text-slate-400">{fmtDate(e.date, lang)}</p>
                  </div>
                  <span className="font-mono text-sm font-bold text-accent-600">-{fmtMoney(e.amount)}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </motion.div>

      {modal && <TransactionForm onClose={() => setModal(false)} />}

      {/* ===== Detail modals ===== */}
      <DetailModal open={detail === "in"} onClose={() => setDetail(null)} icon={ArrowDownCircle}
        title={t("Entrées de la période")} subtitle={t("Tout ce qui est entré dans la caisse")}>
        <DetailList rows={[
          { label: t("Encaissements — réparations & RDV"), value: `+${fmtMoney(data.repairPaysIn)}`, color: "text-emerald-600", sub: t("Paiements reçus sur réparations") },
          { label: t("Encaissements — vente directe"), value: `+${fmtMoney(data.salePaysIn)}`, color: "text-emerald-600", sub: t("Paiements reçus au comptoir") },
          { label: `${t("dont espèces")}`, value: fmtMoney(data.byMethod.cash.total), color: "text-emerald-600", sub: `${data.byMethod.cash.count} ${t("règlement(s)")}` },
          { label: `${t("dont TPE")}`, value: fmtMoney(data.byMethod.tpe.total), color: "text-sky-600", sub: `${data.byMethod.tpe.count} ${t("règlement(s)")}` },
          { label: t("Dépôts manuels"), value: `+${fmtMoney(data.depositsIn)}`, color: "text-emerald-600", sub: `${data.deposits.length} ${t("transactions")}` },
        ]} />
        <div className="mt-3 flex items-center justify-between border-t-2 border-primary-200 pt-3">
          <span className="text-sm font-bold text-primary-900">{t("Total entrées")}</span>
          <span className="font-mono text-lg font-bold text-emerald-600">{fmtMoney(data.totalIn)}</span>
        </div>
      </DetailModal>

      <DetailModal open={detail === "out"} onClose={() => setDetail(null)} icon={ArrowUpCircle}
        title={t("Sorties de la période")} subtitle={t("Tout ce qui est sorti de la caisse")}>
        <DetailList rows={[
          { label: t("Retraits manuels"), value: `−${fmtMoney(data.withdrawals.reduce((s, x) => s + Number(x.amount), 0))}`, color: "text-red-500", sub: `${data.withdrawals.length} ${t("transactions")}` },
          { label: t("Dépenses"), value: `−${fmtMoney(data.exps.reduce((s, e) => s + Number(e.amount), 0))}`, color: "text-accent-600", sub: `${data.exps.length} ${t("dépenses")}` },
        ]} />
        <div className="mt-3 flex items-center justify-between border-t-2 border-primary-200 pt-3">
          <span className="text-sm font-bold text-primary-900">{t("Total sorties")}</span>
          <span className="font-mono text-lg font-bold text-red-500">{fmtMoney(data.totalOut)}</span>
        </div>
      </DetailModal>

      <DetailModal open={detail === "net"} onClose={() => setDetail(null)} icon={Scale}
        title={t("Solde de la période")} subtitle={t("Entrées moins sorties")}>
        <div className="space-y-2">
          <MoneyLine label={t("Total entrées")} value={`+${fmtMoney(data.totalIn)}`} color="text-emerald-600" big />
          <MoneyLine label={t("Total sorties")} value={`−${fmtMoney(data.totalOut)}`} color="text-red-500" big />
        </div>
        <div className="mt-3 flex items-center justify-between border-t-2 border-primary-200 pt-3">
          <span className="text-sm font-bold text-primary-900">{t("Solde de la période")}</span>
          <span className={`font-mono text-lg font-bold ${data.net >= 0 ? "text-emerald-600" : "text-amber-600"}`}>{fmtMoney(data.net)}</span>
        </div>
      </DetailModal>

      <DetailModal open={detail === "repairParts"} onClose={() => setDetail(null)} icon={Wrench}
        title={t("Produits — réparations")} subtitle={t("Pièces posées sur les réparations de la période")}>
        <DetailList empty={t("Aucune pièce posée")} rows={data.repairPartRows.map((p) => ({
          label: p.name, sub: `${p.qty} × ${fmtMoney(p.qty ? p.revenue / p.qty : 0)} · ${t("marge")} ${fmtMoney(p.margin)}`,
          value: fmtMoney(p.revenue), color: "text-emerald-600",
        }))} />
        <div className="mt-3 flex items-center justify-between border-t-2 border-primary-200 pt-3">
          <span className="text-sm font-bold text-primary-900">{t("Total")}</span>
          <span className="font-mono text-lg font-bold text-emerald-600">{fmtMoney(data.repairPartsRevenue)}</span>
        </div>
      </DetailModal>

      <DetailModal open={detail === "posParts"} onClose={() => setDetail(null)} icon={Tag}
        title={t("Produits — vente directe")} subtitle={t("Articles vendus au point de vente sur la période")}>
        <DetailList empty={t("Aucune vente")} rows={data.posPartRows.map((p) => ({
          label: p.name, sub: `${p.qty} × ${fmtMoney(p.qty ? p.revenue / p.qty : 0)} · ${t("marge")} ${fmtMoney(p.margin)}`,
          value: fmtMoney(p.revenue), color: "text-emerald-600",
        }))} />
        <div className="mt-3 flex items-center justify-between border-t-2 border-primary-200 pt-3">
          <span className="text-sm font-bold text-primary-900">{t("Total")}</span>
          <span className="font-mono text-lg font-bold text-emerald-600">{fmtMoney(data.posRevenue)}</span>
        </div>
      </DetailModal>

      <DetailModal open={detail === "services"} onClose={() => setDetail(null)} icon={HardHat}
        title={t("Services & main d'œuvre")} subtitle={t("Prestations facturées sur la période (revenu de main d'œuvre)")}>
        <DetailList empty={t("Aucun service")} rows={data.serviceRows.map((s) => ({
          label: s.name, sub: `${s.count} × ${fmtMoney(s.count ? s.revenue / s.count : 0)}`,
          value: fmtMoney(s.revenue), color: "text-sky-600",
        }))} />
        <div className="mt-3 flex items-center justify-between border-t-2 border-primary-200 pt-3">
          <span className="text-sm font-bold text-primary-900">{t("Total main d'œuvre")}</span>
          <span className="font-mono text-lg font-bold text-sky-600">{fmtMoney(data.servicesRevenue)}</span>
        </div>
        <p className="mt-3 text-[11px] leading-snug text-slate-400">{t("La main d'œuvre n'a pas de coût d'achat : son revenu est entièrement de la marge.")}</p>
      </DetailModal>

      <DetailModal open={detail === "deposits"} onClose={() => setDetail(null)} icon={ArrowDownCircle}
        title={t("Dépôts manuels")} subtitle={t("Dépôts enregistrés dans la caisse sur la période")}>
        <DetailList empty={t("Aucun dépôt")} rows={data.deposits.map((x) => ({
          label: x.description || t("Dépôt"), sub: `${fmtDate(x.date, lang)}${catName(x.categoryId) ? ` · ${catName(x.categoryId)}` : ""}`,
          value: `+${fmtMoney(x.amount)}`, color: "text-emerald-600",
        }))} />
        <div className="mt-3 flex items-center justify-between border-t-2 border-primary-200 pt-3">
          <span className="text-sm font-bold text-primary-900">{t("Total dépôts")}</span>
          <span className="font-mono text-lg font-bold text-emerald-600">{fmtMoney(data.depositsIn)}</span>
        </div>
      </DetailModal>
    </div>
  );
}
