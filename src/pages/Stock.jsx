import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus, Pencil, Trash2, Eye, Package, AlertTriangle, Shuffle, Printer, Check,
  CalendarClock, ScanLine, ClipboardList,
} from "lucide-react";
import { useApp } from "../context";
import { uid, todayISO, fmtMoney, fmtDate, findProductByCode } from "../store";
import { CHROME_PRINT_HINT, randomEan13, normalizeEan13, isValidEan13, scanToEan13, printLabels, loadLabelSize, saveLabelSize, LABEL_SIZES, LABEL_ROTATIONS, loadLabelRotation, saveLabelRotation } from "../barcode";
import {
  Btn, IconBtn, Modal, Confirm, Field, Input, Textarea, Select, SearchBox,
  Empty, PageHeader, CardGrid, itemRise, ViewToggle, Badge, InfoRow, BarcodeLabel,
} from "../components/ui";
import BarcodeScanner from "../components/BarcodeScanner";
import { printLabelsAuto } from "../lib/labelPrinter";
import { useLabelPrinter, LabelBitmapPreview, LabelPrinterStatus } from "../components/LabelPrinter";
import StockAlerts from "../components/StockAlerts";
import LoadMore, { useLoadMore } from "../components/LoadMore";

/**
 * Shared product form — also embedded in the Purchases interface.
 *
 * The sheet only describes *what* the product is and how many are on the shelf.
 * Everything commercial (buy price, sell price, alert threshold, expiry date)
 * belongs to a purchase, because that is where those values actually change.
 */
export function ProductForm({ editing, onClose, onCreated }) {
  const { db, update, t, lang } = useApp();
  const [form, setForm] = useState(() => ({
    name: editing?.name || "",
    description: editing?.description || "",
    brand: editing?.brand || "",
    categoryId: editing?.categoryId || "",
    barcode: editing?.barcode || "",
    qtyCurrent: editing?.qtyCurrent ?? 0,
    trackExpiration: !!editing?.trackExpiration,
    // Commercial data normally set by purchases — editable here to correct a product
    qtyPrincipal: editing?.qtyPrincipal ?? 0,
    purchasePrice: editing?.purchasePrice ?? 0,
    salePrice: editing?.salePrice ?? 0,
    minQty: editing?.minQty ?? 0,
    expiration: editing?.expiration || "",
  }));
  const [newCat, setNewCat] = useState(null); // null | string being typed
  const [copies, setCopies] = useState(1);
  const [labelSize, setLabelSizeState] = useState(loadLabelSize);
  const setLabelSize = (k) => { setLabelSizeState(k); saveLabelSize(k); };
  const [labelRot, setLabelRotState] = useState(loadLabelRotation);
  const setLabelRot = (k) => { setLabelRotState(k); saveLabelRotation(k); };
  const [scanning, setScanning] = useState(false);
  const lp = useLabelPrinter();
  const [labelMsg, setLabelMsg] = useState(null);   // { tone, text, list? }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const hasCode = !!String(form.barcode || "").trim();
  const codeValid = isValidEan13(form.barcode);

  const addCategory = () => {
    if (!newCat?.trim()) return;
    const c = { id: uid(), name: newCat.trim() };
    update((d) => d.categories.push(c));
    setForm((f) => ({ ...f, categoryId: c.id }));
    setNewCat(null);
  };

  const labelEntry = {
    name: form.name.trim() || t("Nom du produit"),
    code: normalizeEan13(form.barcode || randomEan13()),
    price: Number(form.salePrice) || editing?.salePrice || editing?.purchasePrice || 0,
  };
  const labelOptions = {
    size: labelSize,
    rotation: labelRot,
    dpi: lp.settings.dpi,
    store: db.settings.name || "",
    title: t("Étiquettes code-barres"),
    dir: lang === "ar" ? "rtl" : "ltr",
  };

  // Direct vers l'imprimante d'étiquettes si le serveur local la voit, sinon Chrome
  const printLabel = () => {
    const list = [{ ...labelEntry, copies }];
    setLabelMsg(null);
    printLabelsAuto(list, labelOptions).then((r) => {
      if (r.ok && r.mode === "direct") {
        setLabelMsg({ tone: "ok", text: `${r.count} ${t("étiquette(s) envoyée(s) à")} ${r.printer}` });
      } else if (r.ok && r.fallback) {
        setLabelMsg({ tone: "warning", text: `${t("Impression directe indisponible")} — ${t("impression par la fenêtre de Chrome.")}` });
      } else if (!r.ok && r.message) {
        setLabelMsg({ tone: "error", text: t(r.message), list });
      }
    });
  };

  /**
   * Read the barcode already printed on the box instead of generating one.
   *
   * The code has to stay unique: two products sharing it would make the till
   * ring up whichever comes first, so a code already taken is refused and the
   * offending product is named.
   */
  const onScan = (raw) => {
    const code = scanToEan13(raw);
    if (!code) return { ok: false, message: t("Code non reconnu — attendu : EAN-13 ou UPC-A") };
    const owner = findProductByCode(db, code);
    if (owner && owner.id !== editing?.id) {
      return { ok: false, message: `${t("Déjà utilisé par")} ${owner.name}` };
    }
    setForm((f) => ({ ...f, barcode: code }));
    setScanning(false);
    return { ok: true, message: t("Code repris dans la fiche") };
  };

  const save = () => {
    if (!form.name.trim()) return;
    const qty = Math.max(0, Number(form.qtyCurrent) || 0);
    const barcode = hasCode ? normalizeEan13(form.barcode) : "";
    const shared = {
      name: form.name.trim(), description: form.description, brand: form.brand,
      categoryId: form.categoryId, barcode, trackExpiration: !!form.trackExpiration,
    };
    if (editing) {
      update((d) => {
        const i = d.products.findIndex((p) => p.id === editing.id);
        if (i < 0) return;
        d.products[i] = {
          ...d.products[i], ...shared,
          qtyCurrent: qty,
          qtyPrincipal: Math.max(Number(form.qtyPrincipal) || 0, qty),
          purchasePrice: Math.max(0, Number(form.purchasePrice) || 0),
          salePrice: Math.max(0, Number(form.salePrice) || 0),
          minQty: Math.max(0, Number(form.minQty) || 0),
          // Turning the tracking off drops a stale date instead of keeping it hidden
          expiration: form.trackExpiration ? form.expiration || "" : "",
        };
      });
    } else {
      const p = {
        id: uid(), ...shared,
        purchasePrice: 0, salePrice: 0, minQty: 0,
        qtyPrincipal: qty, qtyCurrent: qty,
        expiration: "", createdAt: todayISO(),
      };
      update((d) => d.products.push(p));
      onCreated?.(p);
    }
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={editing ? t("Modifier") : t("Nouveau produit")} width="max-w-2xl"
      footer={<><Btn variant="ghost" onClick={onClose}>{t("Annuler")}</Btn><Btn onClick={save}>{t("Enregistrer")}</Btn></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t("Nom du produit")} required>
          <Input value={form.name} onChange={set("name")} />
        </Field>
        <Field label={t("Marque")}>
          <Input value={form.brand} onChange={set("brand")} />
        </Field>
        <Field label={t("Catégorie")} className="sm:col-span-2">
          <div className="flex gap-2">
            <div className="flex-1">
              <Select value={form.categoryId} onChange={set("categoryId")}>
                <option value="">{t("Choisir...")}</option>
                {db.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <Btn variant="soft" icon={Plus} onClick={() => setNewCat(newCat === null ? "" : null)}>
              {t("Nouvelle catégorie")}
            </Btn>
          </div>
          {newCat !== null && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
              className="mt-2 flex gap-2">
              <Input placeholder={t("Nom de la catégorie")} value={newCat} onChange={(e) => setNewCat(e.target.value)} />
              <Btn onClick={addCategory}>{t("Ajouter")}</Btn>
            </motion.div>
          )}
        </Field>

        <Field label={editing ? t("Quantité actuelle") : t("Quantité en stock")}>
          <Input type="number" min="0" value={form.qtyCurrent} onChange={set("qtyCurrent")} />
        </Field>
        {editing && (
          <>
            <Field label={t("Quantité principale")}>
              <Input type="number" min="0" value={form.qtyPrincipal} onChange={set("qtyPrincipal")} />
            </Field>
            <Field label={t("Quantité minimale (alerte)")}>
              <Input type="number" min="0" value={form.minQty} onChange={set("minQty")} />
            </Field>
            <Field label={t("Prix d'achat")}>
              <Input type="number" min="0" value={form.purchasePrice} onChange={set("purchasePrice")} />
            </Field>
            <Field label={t("Prix de vente")}>
              <Input type="number" min="0" value={form.salePrice} onChange={set("salePrice")} />
            </Field>
          </>
        )}

        {/* Expiry is only a yes/no here — the date itself is captured on the purchase */}
        <Field label={t("Date d'expiration")}>
          <label className="flex h-[46px] cursor-pointer items-center gap-2.5 rounded-xl border border-primary-200 bg-primary-50/40 px-3.5">
            <input type="checkbox" className="h-4 w-4 accent-primary-600"
              checked={!!form.trackExpiration}
              onChange={(e) => setForm((f) => ({ ...f, trackExpiration: e.target.checked }))} />
            <span className="text-[13px] font-semibold text-primary-900">{t("Ce produit expire")}</span>
          </label>
        </Field>
        <AnimatePresence initial={false}>
          {form.trackExpiration && editing && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <Field label={t("Date d'expiration")}>
                <Input type="date" value={form.expiration} onChange={set("expiration")} />
              </Field>
            </motion.div>
          )}
          {form.trackExpiration && !editing && (
            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden rounded-xl bg-sky-50 px-4 py-2.5 text-xs text-sky-700 sm:col-span-2">
              <CalendarClock size={13} className="me-1 inline" />
              {t("La date d'expiration sera demandée lors de l'achat de ce produit.")}
            </motion.p>
          )}
        </AnimatePresence>

        {/* ---- barcode: generate, preview, print ---- */}
        <div className="rounded-xl border border-primary-100 bg-primary-50/30 p-4 sm:col-span-2">
          <Field label={t("Code-barres (EAN-13)")}>
            <div className="flex gap-2">
              <div className="flex-1">
                <Input value={form.barcode} onChange={set("barcode")} inputMode="numeric"
                  className="input font-mono" placeholder={t("Laissez vide ou générez un code")} />
              </div>
              <Btn variant="soft" icon={ScanLine} onClick={() => setScanning(true)}>
                {t("Scanner")}
              </Btn>
              <Btn variant="soft" icon={Shuffle} onClick={() => setForm((f) => ({ ...f, barcode: randomEan13() }))}>
                {t("Aléatoire")}
              </Btn>
            </div>
          </Field>
          {hasCode && (
            <>
              <div className="mt-2">
                {codeValid
                  ? <Badge color="green"><Check size={11} /> {t("Code valide")}</Badge>
                  : <Badge color="orange">{t("Sera corrigé automatiquement")} → <span className="font-mono">{normalizeEan13(form.barcode)}</span></Badge>}
              </div>
              <div className="mt-3 flex flex-col gap-3">
                <div className="self-start rounded-xl bg-white p-2">
                  {lp.direct ? (
                    <LabelBitmapPreview entry={labelEntry} size={labelSize} store={db.settings.name || ""} settings={lp.settings} />
                  ) : (
                    <BarcodeLabel entry={labelEntry} size={labelSize} />
                  )}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <Field label={t("Format")}>
                    <Select value={labelSize} onChange={(e) => setLabelSize(e.target.value)} className="input w-32">
                      {Object.entries(LABEL_SIZES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </Select>
                  </Field>
                  {!lp.direct && (
                    <Field label={t("Rotation")}>
                      <Select value={labelRot} onChange={(e) => setLabelRot(e.target.value)} className="input w-24">
                        {Object.entries(LABEL_ROTATIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </Select>
                    </Field>
                  )}
                  <Field label={t("Copies")}>
                    <Input type="number" min="1" max="200" value={copies}
                      onChange={(e) => setCopies(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
                      className="input w-24 text-center" />
                  </Field>
                  <Btn variant="soft" icon={Printer} onClick={printLabel}>{t("Imprimer l'étiquette")}</Btn>
                </div>
              </div>
              {!lp.direct && <p className="mt-2 text-xs text-slate-500">{t(CHROME_PRINT_HINT)}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <LabelPrinterStatus lp={lp} />
                {labelMsg && (
                  <span className={`text-xs font-semibold ${
                    labelMsg.tone === "ok" ? "text-emerald-700" : labelMsg.tone === "warning" ? "text-amber-700" : "text-red-600"}`}>
                    {labelMsg.text}
                  </span>
                )}
                {labelMsg?.list && (
                  <button type="button" onClick={() => { printLabels(labelMsg.list, labelOptions); setLabelMsg(null); }}
                    className="cursor-pointer text-xs font-bold text-primary-600 underline hover:text-primary-800">
                    {t("Imprimer via Chrome")}
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <Field label={t("Description")} className="sm:col-span-2">
          <Textarea value={form.description} onChange={set("description")} />
        </Field>
      </div>

      <BarcodeScanner
        open={scanning}
        onClose={() => setScanning(false)}
        onScan={onScan}
        title={t("Scanner un code-barres")}
        subtitle={t("Visez l'étiquette du fabricant : le code lu est repris dans la fiche produit.")}
      />
    </Modal>
  );
}

function ProductView({ product, onClose }) {
  const { db, t, lang } = useApp();
  const cat = db.categories.find((c) => c.id === product.categoryId);
  const low = Number(product.qtyCurrent) <= Number(product.minQty);
  return (
    <Modal open onClose={onClose} title={product.name} width="max-w-md">
      {low && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
          <AlertTriangle size={14} /> {t("Stock faible")}
        </p>
      )}
      <InfoRow label={t("Marque")} value={product.brand} />
      <InfoRow label={t("Catégorie")} value={cat?.name} />
      <InfoRow label={t("Code-barres")} value={product.barcode} />
      <InfoRow label={t("Description")} value={product.description} />
      <InfoRow label={t("Prix d'achat")} value={fmtMoney(product.purchasePrice)} />
      <InfoRow label={t("Prix de vente")} value={fmtMoney(product.salePrice)} />
      <InfoRow label={t("Quantité principale")} value={product.qtyPrincipal} />
      <InfoRow label={t("Quantité actuelle")} value={product.qtyCurrent} />
      <InfoRow label={t("Quantité minimale (alerte)")} value={product.minQty} />
      <InfoRow label={t("Date d'expiration")}
        value={product.trackExpiration
          ? (product.expiration ? fmtDate(product.expiration, lang) : t("À définir lors de l'achat"))
          : t("Non suivie")} />
      <InfoRow label={t("Ajouté le")} value={fmtDate(product.createdAt, lang)} />
      <LastInventory product={product} />
    </Modal>
  );
}

/**
 * Lien avec l'interface « Inventaire » : le dernier comptage où figure ce
 * produit, son décalage s'il a été comparé, et si le stock a été corrigé.
 */
function LastInventory({ product }) {
  const { db, t, lang, can } = useApp();
  const hit = (db.inventaires || [])
    .filter((i) => (i.lines || []).some((l) => l.productId === product.id))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  if (!can("inventaire", "view")) return null;
  const line = hit?.lines.find((l) => l.productId === product.id);
  const ecart = hit?.comparison?.lines?.find((l) => l.productId === product.id);
  return (
    <div className="mt-4 rounded-xl border border-primary-100 bg-primary-50/40 p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary-700">
          <ClipboardList size={14} /> {t("Dernier inventaire")}
        </p>
        <button onClick={() => { window.location.hash = "#/inventaire"; }}
          className="cursor-pointer text-xs font-semibold text-primary-600 hover:text-primary-800">
          {t("Ouvrir l'inventaire")} →
        </button>
      </div>
      {!hit ? (
        <p className="text-xs text-slate-400">{t("Ce produit n'a encore jamais été compté.")}</p>
      ) : (
        <>
          <InfoRow label={t("Inventaire")} value={`${hit.ref} — ${fmtDate(hit.date, lang)}`} />
          <InfoRow label={t("Quantité comptée")} value={line?.countedQty} />
          {ecart && (
            <InfoRow label={t("Décalage")}
              value={<span className={ecart.ecart < 0 ? "text-red-600" : ecart.ecart > 0 ? "text-green-600" : ""}>
                {ecart.ecart > 0 ? "+" : ""}{ecart.ecart} ({fmtMoney(Math.abs(ecart.value))})</span>} />
          )}
          <InfoRow label={t("État")} value={hit.status === "corrected" ? t("Stock corrigé") : hit.comparison ? t("Comparé") : t("Non comparé")} />
        </>
      )}
    </div>
  );
}

export default function Stock() {
  const { db, update, t, can, lang } = useApp();
  const [q, setQ] = useState("");
  const [brand, setBrand] = useState("");
  const [cat, setCat] = useState("");
  const [view, setView] = useState("cards");
  const [modal, setModal] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const brands = useMemo(() => [...new Set(db.products.map((p) => p.brand).filter(Boolean))], [db.products]);

  // Les produits sont rangés du plus ancien au plus récent : on les retourne
  // pour ouvrir la page sur les derniers ajoutés.
  const list = useMemo(() => db.products.filter((p) => {
    if (q && !p.name.toLowerCase().includes(q.toLowerCase())) return false;
    if (brand && p.brand !== brand) return false;
    if (cat && p.categoryId !== cat) return false;
    return true;
  }).reverse(), [db.products, q, brand, cat]);

  const { visible, loadMore } = useLoadMore(list, JSON.stringify([q, brand, cat, view]));

  const catName = (id) => db.categories.find((c) => c.id === id)?.name || "—";

  return (
    <div>
      <PageHeader title={t("Gestion de stock")} subtitle={t("Gérez vos produits et votre inventaire")}
        actions={<>
          {can("inventaire", "view") && (
            <Btn variant="soft" icon={ClipboardList} onClick={() => { window.location.hash = "#/inventaire"; }}>{t("Inventaire")}</Btn>
          )}
          {can("stock", "create") && <Btn icon={Plus} onClick={() => setModal("new")}>{t("Nouveau produit")}</Btn>}
        </>} />

      <StockAlerts />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-64">
          <SearchBox value={q} onChange={setQ} placeholder={t("Rechercher un produit...")} />
        </div>
        <div className="w-44">
          <Select value={brand} onChange={(e) => setBrand(e.target.value)}>
            <option value="">{t("Toutes les marques")}</option>
            {brands.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
        </div>
        <div className="w-48">
          <Select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">{t("Toutes les catégories")}</option>
            {db.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div className="ms-auto"><ViewToggle view={view} onChange={setView} /></div>
      </div>

      {list.length === 0 ? (
        <Empty text={t("Aucun produit trouvé")} />
      ) : view === "cards" ? (
        <CardGrid cols="sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((p) => {
            const low = Number(p.qtyCurrent) <= Number(p.minQty);
            return (
              <motion.div key={p.id} variants={itemRise} whileHover={{ y: -4 }}
                className="card flex flex-col p-5">
                <div className="mb-3 flex items-start justify-between">
                  <div className={`rounded-xl p-2.5 text-white shadow-lift ${low ? "bg-gradient-to-br from-rose-500 to-red-600" : "grad-primary"}`}>
                    <Package size={17} />
                  </div>
                  {low
                    ? <Badge color="red">{t("Stock faible")}</Badge>
                    : <Badge color="green">{p.qtyCurrent} {t("en stock")}</Badge>}
                </div>
                <h3 className="text-[14.5px] font-bold leading-snug text-primary-900">{p.name}</h3>
                <p className="mt-0.5 text-xs text-slate-400">{p.brand || "—"} · {catName(p.categoryId)}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-primary-50/70 p-2.5 text-center">
                  <div><p className="text-[10px] text-slate-400">{t("Quantité")}</p><p className={`font-mono text-[13px] font-bold ${low ? "text-red-500" : "text-primary-900"}`}>{p.qtyCurrent} / {p.qtyPrincipal}</p></div>
                  <div><p className="text-[10px] text-slate-400">{t("Prix de vente")}</p><p className="font-mono text-[13px] font-bold text-primary-900">{fmtMoney(p.salePrice || p.purchasePrice)}</p></div>
                </div>
                <div className="mt-4 flex gap-1 border-t border-primary-50 pt-3">
                  <IconBtn icon={Eye} title={t("Voir")} onClick={() => setViewing(p)} />
                  {can("stock", "edit") && <IconBtn icon={Pencil} title={t("Modifier")} onClick={() => setModal({ editing: p })} />}
                  {can("stock", "delete") && <IconBtn icon={Trash2} title={t("Supprimer")} variant="danger" onClick={() => setDeleting(p)} />}
                </div>
              </motion.div>
            );
          })}
        </CardGrid>
      ) : (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="card overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="thead bg-primary-50/60">
              <tr>
                <th>{t("Nom")}</th><th>{t("Marque")}</th><th>{t("Catégorie")}</th>
                <th>{t("Quantité")}</th><th>{t("Prix de vente")}</th><th>{t("Ajouté le")}</th><th>{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const low = Number(p.qtyCurrent) <= Number(p.minQty);
                return (
                  <tr key={p.id} className="trow transition-colors hover:bg-primary-50/40">
                    <td className="font-semibold text-primary-900">{p.name}</td>
                    <td>{p.brand || "—"}</td>
                    <td>{catName(p.categoryId)}</td>
                    <td className={`font-mono font-bold ${low ? "text-red-500" : ""}`}>{p.qtyCurrent}</td>
                    <td className="font-mono">{fmtMoney(p.salePrice || p.purchasePrice)}</td>
                    <td className="text-slate-400">{fmtDate(p.createdAt, lang)}</td>
                    <td>
                      <div className="flex gap-1">
                        <IconBtn icon={Eye} title={t("Voir")} onClick={() => setViewing(p)} />
                        {can("stock", "edit") && <IconBtn icon={Pencil} title={t("Modifier")} onClick={() => setModal({ editing: p })} />}
                        {can("stock", "delete") && <IconBtn icon={Trash2} title={t("Supprimer")} variant="danger" onClick={() => setDeleting(p)} />}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </motion.div>
      )}

      <LoadMore {...loadMore} />

      {modal && <ProductForm editing={modal.editing} onClose={() => setModal(null)} />}
      {viewing && <ProductView product={viewing} onClose={() => setViewing(null)} />}
      <Confirm open={!!deleting} onClose={() => setDeleting(null)}
        onConfirm={() => update((d) => { d.products = d.products.filter((x) => x.id !== deleting.id); })} />
    </div>
  );
}
