import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus, Minus, X, Package, User, UserPlus, ShoppingBag, Percent,
  Trash2, CheckCircle2, AlertTriangle, Printer, Barcode as BarcodeIcon, ScanLine,
  SlidersHorizontal, Lock, Info, Star, Flame,
} from "lucide-react";
import { useApp } from "../context";
import {
  uid, todayISO, fmtMoney, productPrice, applySaleToStock, clientNameOf,
  searchProducts, findProductByCode, digits,
  cleanDiscountRule, hasOwnDiscountRule, globalDiscountRule,
  ruleCapPerUnit, lineDiscountCap, cartDiscountCap,
} from "../store";
import {
  Btn, IconBtn, Field, Input, Select, SearchBox, Empty, PageHeader,
  Badge, MoneyLine, Confirm, Modal, Seg, PayMethodPicker,
} from "../components/ui";
import BarcodeScanner from "../components/BarcodeScanner";
import { printSale } from "./Sales";

// ===== Right column: who is buying =====
// A sale can stay anonymous ("client de passage"), but a sale that leaves a
// balance behind has to be attached to someone we can chase for it.
function ClientPanel({ clientId, setClientId, requireClient }) {
  const { db, update, t } = useApp();
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "" });
  const selected = db.clients.find((c) => c.id === clientId);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return db.clients
      .filter((c) =>
        c.name.toLowerCase().includes(s) ||
        (c.phone || "").replace(/\s/g, "").includes(s.replace(/\s/g, ""))
      )
      .slice(0, 6);
  }, [db.clients, q]);

  const create = () => {
    if (!form.name.trim()) return;
    const c = { id: uid(), name: form.name.trim(), phone: form.phone.trim(), createdAt: todayISO() };
    update((d) => d.clients.push(c));
    setClientId(c.id);
    setCreating(false);
    setForm({ name: "", phone: "" });
    setQ("");
  };

  if (selected) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
        className="flex items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50/60 px-3.5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full grad-primary text-sm font-bold text-white">
            {selected.name.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-primary-900">{selected.name}</p>
            <p className="text-[11px] text-slate-500">{selected.phone || "—"}</p>
          </div>
        </div>
        <IconBtn icon={X} title={t("Retirer")} onClick={() => setClientId("")} />
      </motion.div>
    );
  }

  return (
    <div className="space-y-2.5">
      <SearchBox value={q} onChange={setQ} placeholder={t("Rechercher client (nom ou téléphone)...")} />
      <AnimatePresence>
        {results.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="overflow-hidden rounded-xl border border-primary-100">
            {results.map((c) => (
              <button key={c.id} type="button" onClick={() => { setClientId(c.id); setQ(""); }}
                className="flex w-full items-center justify-between border-b border-primary-50 px-3.5 py-2.5 text-start transition-colors last:border-0 hover:bg-primary-50 cursor-pointer">
                <span className="text-[13px] font-medium text-primary-900">{c.name}</span>
                <span className="text-[11px] text-slate-400">{c.phone}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {!creating ? (
        <div className="flex flex-wrap gap-2">
          <Btn variant="soft" icon={UserPlus} onClick={() => setCreating(true)} className="flex-1">
            {t("Nouveau client")}
          </Btn>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
          className="space-y-2.5 overflow-hidden rounded-xl border border-dashed border-primary-300 bg-primary-50/40 p-3.5">
          <Field label={t("Nom complet")} required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t("Téléphone")}>
            <Input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <div className="flex gap-2">
            <Btn onClick={create}>{t("Créer")}</Btn>
            <Btn variant="ghost" onClick={() => setCreating(false)}>{t("Annuler")}</Btn>
          </div>
        </motion.div>
      )}

      <p className={`rounded-xl px-3.5 py-2.5 text-[11.5px] leading-snug ${
        requireClient ? "bg-red-50 text-red-600" : "bg-slate-50 text-slate-500"
      }`}>
        {requireClient
          ? t("Une vente avec reste à payer doit être rattachée à un client.")
          : t("Laissez vide pour enregistrer la vente en client de passage.")}
      </p>
    </div>
  );
}

// ===== One product tile in the counter grid =====
function ProductTile({ product, inCart, onAdd, favorite, onToggleFavorite }) {
  const { t } = useApp();
  const stock = Number(product.qtyCurrent) || 0;
  const out = stock <= 0;
  return (
    <div className="relative">
    <motion.button
      type="button"
      layout
      whileHover={out ? {} : { y: -3 }}
      whileTap={out ? {} : { scale: 0.97 }}
      disabled={out}
      onClick={() => onAdd(product)}
      className={`card flex flex-col items-start p-3.5 text-start transition-colors ${
        out ? "cursor-not-allowed opacity-55" : "cursor-pointer hover:border-primary-300"
      } ${inCart ? "ring-2 ring-primary-400" : ""}`}
    >
      <div className="mb-2 flex w-full items-start justify-between gap-2">
        <div className={`rounded-lg p-2 text-white ${out ? "bg-slate-300" : "grad-primary"}`}>
          <Package size={15} />
        </div>
        {out
          ? <Badge color="gray">{t("Rupture")}</Badge>
          : <Badge color={stock <= (Number(product.minQty) || 0) ? "orange" : "green"}>{stock}</Badge>}
      </div>
      <p className="line-clamp-2 text-[13px] font-bold leading-snug text-primary-900">{product.name}</p>
      <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
        {product.brand || product.description || "—"}
      </p>
      <p className="mt-2 font-mono text-sm font-extrabold text-primary-700">{fmtMoney(productPrice(product))}</p>
    </motion.button>
    <button type="button" onClick={() => onToggleFavorite(product.id)}
      title={favorite ? t("Retirer des favoris") : t("Ajouter aux favoris")}
      aria-pressed={favorite}
      className={`absolute bottom-2.5 end-2.5 cursor-pointer rounded-lg p-1.5 transition-colors ${
        favorite ? "text-amber-500 hover:bg-amber-50" : "text-slate-300 hover:bg-primary-50 hover:text-amber-400"
      }`}>
      <Star size={15} fill={favorite ? "currentColor" : "none"} />
    </button>
    </div>
  );
}

// Favoris du point de vente : propres à chaque utilisateur, gardés sur ce poste.
const favKey = (userId) => `garage.pos.favorites.${userId || "anon"}`;
const readFavorites = (userId) => {
  try {
    const v = JSON.parse(localStorage.getItem(favKey(userId)) || "[]");
    return Array.isArray(v) ? v : [];
  } catch { return []; }
};
const POPULAR_COUNT = 12;

// ===== Admin only: discount ceilings =====
//
// « De combien peut-on baisser le prix ? » se règle une fois pour tout le
// catalogue, puis article par article pour les exceptions. L'écran n'est ouvert
// qu'à l'administrateur : un vendeur lit le plafond, il ne le fixe pas — et la
// base refuse l'écriture même si la requête est forgée à la main.

function RuleEditor({ rule, onChange, sample }) {
  const { t } = useApp();
  const r = cleanDiscountRule(rule);
  return (
    <div className="space-y-2.5">
      <Seg
        value={r.mode}
        onChange={(mode) => onChange({ ...r, mode })}
        options={[
          { value: "amount", label: t("Montant fixe (DA)") },
          { value: "percent", label: t("Pourcentage (%)") },
        ]}
      />
      <div className="flex items-center gap-2">
        <Input
          type="number" min="0" step="any" value={r.value}
          onChange={(e) => onChange({ ...r, value: Math.max(0, Number(e.target.value) || 0) })}
        />
        <span className="shrink-0 text-xs font-semibold text-slate-500">
          {r.mode === "percent" ? "%" : "DA"}
        </span>
      </div>
      <p className="text-[11px] leading-snug text-slate-500">
        {sample > 0
          ? `${t("Sur un prix de")} ${fmtMoney(sample)} : ${t("réduction maximale")} ${fmtMoney(ruleCapPerUnit(r, sample))} ${t("par unité vendue")}`
          : t("Plafond appliqué à chaque unité vendue.")}
      </p>
    </div>
  );
}

function DiscountSettings({ open, onClose }) {
  const { db, update, t } = useApp();
  const [q, setQ] = useState("");

  const global = globalDiscountRule(db);
  const tuned = db.products.filter(hasOwnDiscountRule);

  // On ne propose à la recherche que les articles qui suivent encore le global :
  // ceux déjà réglés sont juste en dessous, avec leur propre plafond.
  const results = useMemo(() => {
    if (!q.trim()) return [];
    return searchProducts(db.products.filter((p) => !hasOwnDiscountRule(p)), q, 6);
  }, [db.products, q]);

  const setGlobal = (patch) =>
    update((d) => { d.settings.discount = cleanDiscountRule({ ...globalDiscountRule(d), ...patch }); });

  const setProductRule = (id, patch) =>
    update((d) => {
      const p = d.products.find((x) => x.id === id);
      if (!p) return;
      // Un article qu'on détache du global part de la valeur globale : le
      // plafond ne bouge qu'au moment où l'administrateur le change vraiment.
      const base = hasOwnDiscountRule(p) ? cleanDiscountRule(p.discountRule) : globalDiscountRule(d);
      p.discountRule = cleanDiscountRule({ ...base, ...patch });
    });

  const clearProductRule = (id) =>
    update((d) => {
      const p = d.products.find((x) => x.id === id);
      if (p) p.discountRule = {};   // `{}` : de nouveau aligné sur le global
    });

  return (
    <Modal open={open} onClose={onClose} title={t("Paramètres de réduction")} width="max-w-3xl"
      footer={<Btn icon={CheckCircle2} onClick={onClose}>{t("Terminé")}</Btn>}>
      <div className="space-y-5">
        <p className="flex items-start gap-2 rounded-xl bg-primary-50 px-3.5 py-2.5 text-[11.5px] leading-snug text-primary-700">
          <Info size={13} className="mt-0.5 shrink-0" />
          {t("Le plafond global s'applique à tous les articles. Un article réglé séparément suit son propre plafond ; tous les autres gardent le global.")}
        </p>

        {/* ---- global ---- */}
        <section className="rounded-2xl border border-primary-200 bg-white p-4">
          <h4 className="mb-3 flex items-center gap-2 text-[13px] font-bold text-primary-900">
            <Percent size={14} className="text-primary-500" />
            {t("Plafond global")}
          </h4>

          <label className="mb-3 flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" className="h-4 w-4 accent-primary-600"
              checked={global.enabled} onChange={(e) => setGlobal({ enabled: e.target.checked })} />
            <span className="text-[13px] font-semibold text-primary-900">
              {t("Autoriser les réductions au comptoir")}
            </span>
          </label>

          {global.enabled ? (
            <RuleEditor rule={global} onChange={setGlobal} sample={0} />
          ) : (
            <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11.5px] leading-snug text-slate-500">
              {t("Aucune réduction ne sera possible, sauf sur les articles réglés séparément ci-dessous.")}
            </p>
          )}
        </section>

        {/* ---- per product ---- */}
        <section className="rounded-2xl border border-primary-200 bg-white p-4">
          <h4 className="mb-1 flex items-center gap-2 text-[13px] font-bold text-primary-900">
            <Package size={14} className="text-primary-500" />
            {t("Plafonds par article")}
          </h4>
          <p className="mb-3 text-[11.5px] text-slate-500">
            {t("Cherchez un article par son nom ou son code-barres pour lui donner son propre plafond.")}
          </p>

          <SearchBox value={q} onChange={setQ}
            placeholder={t("Rechercher par nom ou code-barres...")} />

          <AnimatePresence>
            {results.length > 0 && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="mt-2 overflow-hidden rounded-xl border border-primary-100">
                {results.map((p) => (
                  <button key={p.id} type="button"
                    onClick={() => { setProductRule(p.id, {}); setQ(""); }}
                    className="flex w-full items-center justify-between gap-3 border-b border-primary-50 px-3.5 py-2.5 text-start transition-colors last:border-0 hover:bg-primary-50 cursor-pointer">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-primary-900">{p.name}</span>
                      <span className="block truncate text-[11px] text-slate-400">
                        {p.barcode || p.brand || "—"}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[12px] font-bold text-primary-700">
                      {fmtMoney(productPrice(p))}
                    </span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {q.trim() && results.length === 0 && (
            <p className="mt-2 text-[11.5px] text-slate-400">{t("Aucun produit trouvé")}</p>
          )}

          <div className="mt-4 space-y-3">
            {tuned.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-[11.5px] text-slate-500">
                {t("Aucun article réglé séparément : tout le catalogue suit le plafond global.")}
              </p>
            ) : (
              tuned.map((p) => {
                const rule = cleanDiscountRule(p.discountRule);
                const price = productPrice(p);
                return (
                  <motion.div key={p.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border border-primary-100 bg-primary-50/30 p-3.5">
                    <div className="mb-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold text-primary-900">{p.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {p.barcode ? `${p.barcode} · ` : ""}{fmtMoney(price)}
                        </p>
                      </div>
                      <IconBtn icon={Trash2} variant="danger" title={t("Revenir au plafond global")}
                        onClick={() => clearProductRule(p.id)} />
                    </div>
                    <label className="mb-2.5 flex cursor-pointer items-center gap-2.5">
                      <input type="checkbox" className="h-4 w-4 accent-primary-600"
                        checked={rule.enabled}
                        onChange={(e) => setProductRule(p.id, { enabled: e.target.checked })} />
                      <span className="text-[12.5px] font-semibold text-primary-900">
                        {t("Réduction autorisée sur cet article")}
                      </span>
                    </label>
                    {rule.enabled && (
                      <RuleEditor rule={rule} onChange={(next) => setProductRule(p.id, next)} sample={price} />
                    )}
                  </motion.div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </Modal>
  );
}

// ===== Page =====
export default function Pos() {
  const { db, update, t, lang, can, currentUser } = useApp();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [lines, setLines] = useState([]);       // [{ productId, qty, price }]
  const [clientId, setClientId] = useState("");
  const [discountOn, setDiscountOn] = useState(false);
  const [discount, setDiscount] = useState("");
  const [paid, setPaid] = useState(null);       // null => "pays the whole thing"
  const [method, setMethod] = useState("cash");  // mode de règlement : espèces ou TPE
  const [saleDate, setSaleDate] = useState(todayISO); // modifiable par l'admin seul
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null);       // last saved sale, for the receipt
  const [clearing, setClearing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [tuning, setTuning] = useState(false);   // écran des plafonds, admin seul
  const [showAll, setShowAll] = useState(false);  // catalogue complet au lieu des populaires
  const favUser = currentUser?.userId || currentUser?.id;
  const [favorites, setFavorites] = useState(() => readFavorites(favUser));
  useEffect(() => { setFavorites(readFavorites(favUser)); }, [favUser]);
  const toggleFavorite = (id) =>
    setFavorites((fs) => {
      const next = fs.includes(id) ? fs.filter((x) => x !== id) : [...fs, id];
      try { localStorage.setItem(favKey(favUser), JSON.stringify(next)); } catch { /* poste sans stockage */ }
      return next;
    });

  const canCreate = can("pos", "create");
  // Régler les plafonds de réduction n'est pas une permission de page : c'est
  // réservé à l'administrateur, et le bouton n'existe pas ailleurs.
  const isAdmin = currentUser?.kind === "admin";

  // ---- catalogue ----
  // Même moteur de recherche que la fiche de réparation : insensible aux
  // accents et à la casse, mots dans n'importe quel ordre, code-barres accepté.
  const products = useMemo(() => {
    const inCategory = cat ? db.products.filter((p) => p.categoryId === cat) : db.products;
    return searchProducts(inCategory, q);
  }, [db.products, q, cat]);

  // Quantités vendues par article, toutes ventes confondues.
  const soldQty = useMemo(() => {
    const m = new Map();
    for (const s of db.sales || []) {
      for (const it of s.items || []) m.set(it.productId, (m.get(it.productId) || 0) + (Number(it.qty) || 0));
    }
    return m;
  }, [db.sales]);

  // Sans recherche ni catégorie, l'écran ne montre que les favoris puis les
  // 12 articles les plus vendus : le comptoir reste lisible même avec un
  // gros catalogue. La recherche, elle, porte toujours sur tout le stock.
  const browsing = !q.trim() && !cat && !showAll;
  const shown = useMemo(() => {
    const favSet = new Set(favorites);
    const favs = products.filter((p) => favSet.has(p.id));
    const rest = products.filter((p) => !favSet.has(p.id));
    if (!browsing) return [...favs, ...rest];
    const popular = rest
      .map((p, i) => ({ p, i, n: soldQty.get(p.id) || 0 }))
      .sort((a, b) => b.n - a.n || a.i - b.i)
      .slice(0, POPULAR_COUNT)
      .map((x) => x.p);
    return [...favs, ...popular];
  }, [products, favorites, browsing, soldQty]);

  // ---- cart ----
  const stockOf = (id) => Number(db.products.find((p) => p.id === id)?.qtyCurrent) || 0;

  const addProduct = (p) => {
    setErr("");
    setLines((ls) => {
      const found = ls.find((l) => l.productId === p.id);
      if (!found) return [...ls, { productId: p.id, qty: 1, price: productPrice(p) }];
      return ls.map((l) =>
        l.productId === p.id
          ? { ...l, qty: Math.min(stockOf(p.id), l.qty + 1) }
          : l
      );
    });
  };
  /**
   * Une lecture de code-barres — caméra du téléphone, douchette USB, ou
   * validation au clavier dans le champ de recherche — passe toutes par ici.
   */
  const scanCode = (code) => {
    const p = findProductByCode(db, code);
    if (!p) return { ok: false, message: t("Aucun produit avec ce code-barres") };
    if ((Number(p.qtyCurrent) || 0) <= 0) {
      return { ok: false, message: `${p.name} — ${t("Rupture")}` };
    }
    addProduct(p);
    setQ("");
    const qty = (lines.find((l) => l.productId === p.id)?.qty || 0) + 1;
    return { ok: true, message: `${p.name} × ${Math.min(qty, Number(p.qtyCurrent) || 1)}` };
  };

  // Entrée dans la recherche : si ce qui est saisi est un code-barres connu,
  // l'article part directement au ticket au lieu de simplement filtrer.
  const onSearchKey = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (digits(q).length >= 6 && findProductByCode(db, q)) { scanCode(q); return; }
    if (products.length === 1) { addProduct(products[0]); setQ(""); }
  };

  const setLine = (id, patch) =>
    setLines((ls) => ls.map((l) => (l.productId === id ? { ...l, ...patch } : l)));
  const setQty = (id, qty) => {
    const capped = Math.max(1, Math.min(stockOf(id), Number(qty) || 1));
    setLine(id, { qty: capped });
  };
  const removeLine = (id) => setLines((ls) => ls.filter((l) => l.productId !== id));

  // ---- money ----
  const subtotal = lines.reduce((s, l) => s + (Number(l.price) || 0) * (Number(l.qty) || 0), 0);

  // Ce que le ticket autorise à retirer : la somme des plafonds de ses lignes,
  // chacune suivant le réglage de son article ou, à défaut, le réglage global.
  const maxDiscount = useMemo(
    () => Math.min(subtotal, cartDiscountCap(db, lines)),
    [db.products, db.settings.discount, lines, subtotal]
  );
  const discountBlocked = maxDiscount <= 0;
  const typedDiscount = Math.max(0, Number(discount) || 0);
  const overLimit = discountOn && typedDiscount > maxDiscount;
  const discountValue = discountOn ? Math.min(maxDiscount, typedDiscount) : 0;
  const total = Math.max(0, subtotal - discountValue);
  // `paid === null` : « le client paie tout » — le montant suit le total, quoi
  // qu'il arrive au ticket. Un nombre : montant saisi à la main.
  const paidInFull = paid === null;
  const shownPaid = paidInFull ? total : Math.max(0, Number(paid) || 0);
  const rest = Math.max(0, total - shownPaid);
  const change = Math.max(0, shownPaid - total);   // client overpaid → give back
  const requireClient = rest > 0 && !clientId;

  const reset = () => {
    setLines([]); setClientId(""); setDiscountOn(false); setDiscount("");
    setPaid(null); setMethod("cash"); setErr(""); setQ(""); setSaleDate(todayISO());
  };

  const save = () => {
    setErr("");
    if (!lines.length) { setErr(t("Ajoutez au moins un produit")); return; }
    if (requireClient) { setErr(t("Une vente avec reste à payer doit être rattachée à un client.")); return; }
    // Dernier verrou : le plafond vaut aussi pour un montant tapé puis laissé
    // tel quel, et il est recalculé ici sur le ticket réellement enregistré.
    if (overLimit) {
      setErr(`${t("Montant supérieur au plafond autorisé")} (${fmtMoney(maxDiscount)})`);
      return;
    }

    // Seul l'administrateur peut antidater une vente ; un employé vend toujours à la date du jour.
    const date = isAdmin && saleDate ? saleDate : todayISO();
    // « Le client paie tout » encaisse exactement le total : la vente est payée.
    // Un montant saisi n'encaisse jamais plus que le dû — le surplus est de la
    // monnaie rendue — et ce qui manque reste en dette sur le client.
    const banked = paidInFull ? total : Math.min(shownPaid, total);
    const seq = Number(db.counters?.sale) || 1;
    const sale = {
      id: uid(),
      ref: `VNT-${String(seq).padStart(4, "0")}`,
      clientId,
      date,
      items: lines.map((l) => ({
        productId: l.productId,
        name: db.products.find((p) => p.id === l.productId)?.name || "",
        qty: Number(l.qty) || 0,
        price: Number(l.price) || 0,
      })),
      subtotal,
      discount: { enabled: discountOn, amount: discountValue },
      total,
      payments: banked > 0 ? [{ id: uid(), amount: banked, date, method }] : [],
      createdBy: currentUser
        ? { id: currentUser.id, name: currentUser.name || currentUser.username || "", kind: currentUser.kind }
        : null,
      createdAt: date,
    };

    update((d) => {
      // The counter read above comes from the last committed document; re-deriving
      // it here is what actually guarantees a unique reference. `sale` is the very
      // object stored, so the receipt banner shows the same number.
      const n = Number(d.counters.sale) || 1;
      d.counters.sale = n + 1;
      sale.ref = `VNT-${String(n).padStart(4, "0")}`;
      applySaleToStock(d, sale, -1);
      d.sales.unshift(sale);
    });

    setDone(sale);
    reset();
  };

  return (
    <div>
      <PageHeader
        title={t("Point de vente")}
        subtitle={t("Vendez les produits du comptoir et encaissez sur place")}
        actions={
          <>
            {isAdmin && (
              <Btn variant="soft" icon={SlidersHorizontal} onClick={() => setTuning(true)}>
                {t("Paramètres de réduction")}
              </Btn>
            )}
            {lines.length > 0 && (
              <Btn variant="danger" icon={Trash2} onClick={() => setClearing(true)}>{t("Vider le panier")}</Btn>
            )}
          </>
        }
      />

      <AnimatePresence>
        {done && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
            <CheckCircle2 size={18} className="text-emerald-600" />
            <p className="text-sm font-semibold text-emerald-700">
              {t("Vente enregistrée")} · <span className="font-mono">{done.ref}</span> · {fmtMoney(done.total)}
            </p>
            <div className="ms-auto flex gap-2">
              <Btn variant="soft" icon={Printer} onClick={() => printSale(done, db, t, lang)}>{t("Imprimer")}</Btn>
              <Btn variant="ghost" onClick={() => setDone(null)}>{t("Fermer")}</Btn>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* ===== Ticket ===== */}
        <div className="xl:order-2 xl:sticky xl:top-24 xl:flex xl:h-[calc(100vh-7.5rem)] xl:flex-col">
          <div className="card flex flex-col overflow-hidden xl:min-h-0 xl:flex-1">
            <div className="flex items-center gap-2.5 border-b border-primary-100/70 bg-gradient-to-r from-primary-50/80 to-white px-4 py-3">
              <div className="rounded-lg grad-primary p-1.5 text-white"><ShoppingBag size={15} /></div>
              <h3 className="text-sm font-bold text-primary-900">{t("Ticket de vente")}</h3>
              <Badge className="ms-auto">{lines.length}</Badge>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
            {/* client */}
            <div className="border-b border-primary-50 px-4 py-3.5">
              <p className="label flex items-center gap-1.5"><User size={12} /> {t("Client")}</p>
              <ClientPanel clientId={clientId} setClientId={setClientId} requireClient={requireClient} />
            </div>

            {/* lines */}
            <div className="space-y-2 px-4 py-3.5">
              {lines.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-400">
                  {t("Cliquez sur un produit pour l'ajouter au ticket")}
                </p>
              )}
              {lines.map((l) => {
                const p = db.products.find((x) => x.id === l.productId);
                if (!p) return null;
                const max = Number(p.qtyCurrent) || 0;
                return (
                  <motion.div key={l.productId} layout initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }}
                    className="rounded-xl border border-primary-100 bg-white p-3">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold text-primary-900">{p.name}</p>
                        <p className="text-[11px] text-slate-400">{max} {t("en stock")}</p>
                      </div>
                      <IconBtn icon={X} title={t("Retirer")} variant="danger" onClick={() => removeLine(l.productId)} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <IconBtn icon={Minus} title="-"
                          onClick={() => (l.qty <= 1 ? removeLine(l.productId) : setQty(l.productId, l.qty - 1))} />
                        <input type="number" min="1" max={max} value={l.qty}
                          onChange={(e) => setQty(l.productId, e.target.value)}
                          className="input h-9 w-14 px-1 py-1 text-center font-mono text-sm" />
                        <IconBtn icon={Plus} title="+" onClick={() => setQty(l.productId, l.qty + 1)} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isAdmin ? (
                          // L'administrateur seul peut ajuster le prix au comptoir ;
                          // l'employé vend au prix du catalogue.
                          <input type="number" min="0" step="any" value={l.price}
                            title={t("Prix de vente")}
                            onChange={(e) => setLine(l.productId, {
                              price: e.target.value === "" ? "" : Math.max(0, Number(e.target.value) || 0),
                            })}
                            className="input h-9 w-24 px-1.5 py-1 text-end font-mono text-sm" />
                        ) : (
                          <span className="w-24 text-end font-mono text-sm text-slate-500" title={t("Prix de vente")}>
                            {fmtMoney(Number(l.price) || 0)}
                          </span>
                        )}
                        <span className="w-24 text-end font-mono text-[13px] font-extrabold text-primary-900">
                          {fmtMoney((Number(l.price) || 0) * (Number(l.qty) || 0))}
                        </span>
                      </div>
                    </div>
                    {discountOn && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Percent size={10} className="shrink-0 text-primary-400" />
                        {t("Réduction max")} : {fmtMoney(lineDiscountCap(db, p, l.price, l.qty))}
                        {hasOwnDiscountRule(p) && (
                          <span className="rounded bg-primary-100 px-1.5 py-0.5 text-[10px] font-semibold text-primary-700">
                            {t("plafond propre")}
                          </span>
                        )}
                      </p>
                    )}
                    {l.qty >= max && (
                      <p className="mt-1.5 text-[11px] font-medium text-accent-600">{t("Stock maximum atteint")}</p>
                    )}
                  </motion.div>
                );
              })}
            </div>

            {/* discount — défile avec le ticket */}
            <div className="border-t border-primary-50 px-4 py-3">
              <div className="rounded-xl border border-primary-200 bg-white/70 p-3">
                <label className={`flex items-center gap-2.5 ${
                  discountBlocked ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                }`}>
                  <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={discountOn}
                    disabled={discountBlocked}
                    onChange={(e) => { setDiscountOn(e.target.checked); setDiscount(""); setPaid(null); }} />
                  {discountBlocked
                    ? <Lock size={13} className="text-slate-400" />
                    : <Percent size={13} className="text-primary-500" />}
                  <span className="text-[13px] font-semibold text-primary-900">{t("Appliquer une réduction")}</span>
                </label>

                {/* Le plafond est annoncé avant la saisie : le vendeur sait ce
                    qu'il peut accorder au lieu de le découvrir en étant refusé. */}
                {discountBlocked ? (
                  lines.length > 0 && (
                    <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] leading-snug text-slate-500">
                      {t("Aucune réduction n'est autorisée sur les articles de ce ticket.")}
                    </p>
                  )
                ) : (
                  <p className="mt-2 flex items-start gap-1.5 text-[11.5px] font-semibold text-primary-700">
                    <Info size={12} className="mt-0.5 shrink-0" />
                    {t("Réduction maximale autorisée")} : {fmtMoney(maxDiscount)}
                  </p>
                )}

                <AnimatePresence initial={false}>
                  {discountOn && !discountBlocked && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                      <div className="mt-2.5">
                        <Input type="number" min="0" max={maxDiscount} value={discount}
                          placeholder="0"
                          onChange={(e) => { setDiscount(e.target.value); setPaid(null); }} />
                        {overLimit ? (
                          <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-[11.5px] font-semibold leading-snug text-red-600" role="alert">
                            <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                            {t("Montant supérieur au plafond autorisé")} ({fmtMoney(maxDiscount)}) — {t("corrigez le montant pour encaisser.")}
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-slate-400">
                            {t("Montant déduit du total")} — {fmtMoney(discountValue)}
                          </p>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
            </div>

            {/* totals — toujours visibles, le bouton d'encaissement aussi */}
            <div className="shrink-0 space-y-2.5 border-t border-primary-100 bg-primary-50/40 px-4 py-3">
              <MoneyLine label={t("Sous-total")} value={fmtMoney(subtotal)} />
              {discountValue > 0 && (
                <MoneyLine label={t("Réduction")} value={`- ${fmtMoney(discountValue)}`} color="text-accent-600" />
              )}
              <div className="rounded-xl border-2 border-primary-300 bg-white px-3 py-2">
                <MoneyLine label={t("Total à payer")} value={fmtMoney(total)} big />
              </div>

              {isAdmin && (
                <Field label={t("Date de vente")}>
                  <Input type="date" value={saleDate} max={todayISO()}
                    onChange={(e) => setSaleDate(e.target.value)} />
                </Field>
              )}

              {shownPaid > 0 && <PayMethodPicker value={method} onChange={setMethod} />}

              {/* Par défaut le client règle tout : la vente part payée. Dès que
                  le montant est modifié à la main, le reste devient une dette. */}
              <label className="flex cursor-pointer items-center gap-2.5">
                <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={paidInFull}
                  onChange={(e) => setPaid(e.target.checked ? null : total)} />
                <span className="text-[13px] font-semibold text-primary-900">{t("Le client paie tout")}</span>
              </label>

              <div className="grid grid-cols-2 items-end gap-3">
                <Field label={t("Le client paie")}>
                  <Input type="number" min="0" step="any" value={shownPaid}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setPaid(e.target.value === "" ? 0 : Number(e.target.value))} />
                </Field>
                <div className="pb-2.5">
                  <MoneyLine label={t("Reste")} value={fmtMoney(rest)}
                    color={rest > 0 ? "text-red-500" : "text-emerald-600"} />
                </div>
              </div>
              {change > 0 && (
                <MoneyLine label={t("Monnaie à rendre")} value={fmtMoney(change)} color="text-sky-600" />
              )}

              {rest > 0 && (
                <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] leading-snug text-amber-700">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  {clientId
                    ? `${t("Cette vente sera enregistrée en dette pour")} ${clientNameOf(db, clientId, t)}.`
                    : t("Une vente avec reste à payer doit être rattachée à un client.")}
                </p>
              )}

              {err && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600" role="alert">{err}</p>
              )}

              {canCreate && (
                <Btn
                  variant={rest > 0 ? "accent" : "primary"}
                  icon={CheckCircle2}
                  className="w-full"
                  disabled={!lines.length || requireClient || overLimit}
                  onClick={save}
                >
                  {rest > 0 ? t("Enregistrer en dette") : t("Encaisser la vente")}
                </Btn>
              )}
            </div>
          </div>

          <p className="mt-2 flex shrink-0 items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
            <BarcodeIcon size={12} className="shrink-0" />
            {t("Astuce : scannez avec la caméra, une douchette, ou tapez le code puis Entrée")}
          </p>
        </div>

        {/* ===== Counter ===== */}
        <div className="min-w-0">
          <div className="card mb-4 flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-[220px] flex-1">
              <SearchBox value={q} onChange={setQ} onKeyDown={onSearchKey}
                placeholder={t("Rechercher par nom, description ou code-barres...")} />
            </div>
            <Btn variant="soft" icon={ScanLine} onClick={() => setScanning(true)}>
              {t("Scanner")}
            </Btn>
            <div className="w-52">
              <Select value={cat} onChange={(e) => setCat(e.target.value)}>
                <option value="">{t("Toutes les catégories")}</option>
                {db.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <Seg value={showAll ? "all" : "popular"} onChange={(v) => setShowAll(v === "all")} options={[
              { value: "popular", label: t("Populaires") },
              { value: "all", label: t("Tout le catalogue") },
            ]} />
            <Badge className="ms-auto">{shown.length} / {products.length}</Badge>
          </div>

          {browsing && (
            <p className="mb-3 flex items-center gap-1.5 text-[11.5px] text-slate-500">
              <Flame size={13} className="text-accent-500" />
              {t("Vos favoris, puis les 12 articles les plus vendus. Touchez l'étoile pour épingler un article en tête.")}
            </p>
          )}

          {shown.length === 0 ? (
            <Empty text={t("Aucun produit trouvé")} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
              {shown.map((p) => (
                <ProductTile key={p.id} product={p}
                  inCart={lines.some((l) => l.productId === p.id)}
                  favorite={favorites.includes(p.id)}
                  onToggleFavorite={toggleFavorite}
                  onAdd={addProduct} />
              ))}
            </div>
          )}
        </div>
      </div>

      <BarcodeScanner
        open={scanning}
        onClose={() => setScanning(false)}
        onScan={scanCode}
        title={t("Scanner un produit")}
        subtitle={t("Chaque code-barres reconnu est ajouté au ticket de vente.")}
      />

      {isAdmin && <DiscountSettings open={tuning} onClose={() => setTuning(false)} />}

      <Confirm open={clearing} onClose={() => setClearing(false)} onConfirm={reset}
        title={t("Vider le panier")} message={t("Le ticket en cours sera effacé.")}
        confirmLabel={t("Vider le panier")} />
    </div>
  );
}
