import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, Wrench, Sparkles, Boxes, ShoppingCart, Users, Truck,
  HardHat, Receipt, Landmark, BarChart3, Settings, LogOut, Menu, X, Languages,
  Barcode, ClipboardList, Loader2, Check, CloudOff, Store, ScrollText, LineChart,
} from "lucide-react";
import { useApp } from "../context";

// Navigation grouped into labelled sections for a calmer, better-organised menu.
export const NAV_GROUPS = [
  {
    label: "Principal",
    items: [
      { key: "dashboard", label: "Tableau de bord", icon: LayoutDashboard },
    ],
  },
  {
    label: "Atelier",
    items: [
      { key: "repairs", label: "Réparations & RDV", icon: Wrench },
      { key: "services", label: "Services", icon: Sparkles },
    ],
  },
  {
    label: "Catalogue & stock",
    items: [
      { key: "stock", label: "Gestion de stock", icon: Boxes },
      { key: "inventaire", label: "Inventaire", icon: ClipboardList },
      { key: "barcodes", label: "Codes-barres", icon: Barcode },
      { key: "purchases", label: "Achats", icon: ShoppingCart },
    ],
  },
  {
    label: "Ventes",
    items: [
      { key: "pos", label: "Point de vente", icon: Store },
      { key: "sales", label: "Ventes", icon: ScrollText },
    ],
  },
  {
    label: "Répertoire",
    items: [
      { key: "clients", label: "Clients", icon: Users },
      { key: "suppliers", label: "Fournisseurs", icon: Truck },
      { key: "workers", label: "Employés", icon: HardHat },
    ],
  },
  {
    label: "Finances",
    items: [
      { key: "expenses", label: "Dépenses", icon: Receipt },
      { key: "caisse", label: "Caisse", icon: Landmark },
    ],
  },
  {
    label: "Pilotage",
    items: [
      { key: "reports", label: "Rapports", icon: BarChart3 },
      { key: "analytics", label: "Analyse", icon: LineChart },
    ],
  },
  {
    label: "Système",
    items: [
      { key: "settings", label: "Paramètres", icon: Settings },
    ],
  },
];

// Flat list kept for lookups elsewhere (e.g. Workers page).
export const NAV = NAV_GROUPS.flatMap((g) => g.items);

function LangSwitch() {
  const { lang, setLang } = useApp();
  return (
    <div className="inline-flex items-center gap-1 rounded-xl bg-white/70 border border-primary-100 p-1 shadow-soft">
      <Languages size={14} className="ms-1.5 text-primary-400" />
      {["fr", "ar"].map((l) => (
        <button key={l} onClick={() => setLang(l)}
          className={`relative rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors ${lang === l ? "text-white" : "text-slate-500 hover:text-primary-700"}`}>
          {lang === l && (
            <motion.span layoutId="lang-pill" className="absolute inset-0 rounded-lg grad-primary"
              transition={{ type: "spring", stiffness: 400, damping: 30 }} />
          )}
          <span className="relative z-10">{l === "fr" ? "FR" : "ع"}</span>
        </button>
      ))}
    </div>
  );
}

// Writes are debounced and asynchronous, so surface where they stand.
function SaveState() {
  const { saveState, t } = useApp();
  if (saveState === "idle") return null;
  const map = {
    saving: { icon: Loader2, label: t("Enregistrement…"), cls: "text-slate-400", spin: true },
    saved: { icon: Check, label: t("Enregistré"), cls: "text-emerald-600" },
    error: { icon: CloudOff, label: t("Non enregistré"), cls: "text-red-600" },
  };
  const { icon: Icon, label, cls, spin } = map[saveState];
  return (
    <span className={`hidden items-center gap-1.5 text-xs font-medium sm:inline-flex ${cls}`} title={label}>
      <Icon size={14} className={spin ? "animate-spin" : ""} />
      {label}
    </span>
  );
}

function SidebarContent({ page, setPage, onNavigate }) {
  const { t, can, logout, db, currentUser } = useApp();
  // Keep only groups the user may see, dropping empty ones.
  const groups = NAV_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((n) => can(n.key, "view")) }))
    .filter((g) => g.items.length > 0);

  let idx = 0; // running index, for a gentle cascade across all items
  return (
    <div className="sidebar-scroll relative flex h-full flex-col overflow-hidden">
      {/* decorative glows */}
      <div className="pointer-events-none absolute -top-24 -end-20 h-56 w-56 rounded-full bg-sky-400/20 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 -start-24 h-64 w-64 rounded-full bg-fuchsia-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-10 end-0 h-52 w-52 rounded-full bg-violet-500/15 blur-3xl" />

      {/* Brand */}
      <div className="relative z-10 flex items-center gap-3 px-5 pb-5 pt-6">
        <motion.div whileHover={{ rotate: -10, scale: 1.08 }}
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-white/25 to-white/5 text-white shadow-lift ring-1 ring-white/20 backdrop-blur">
          {db.settings.logo
            ? <img src={db.settings.logo} alt="logo" className="h-8 w-8 rounded-lg object-cover" />
            : <Wrench size={22} />}
        </motion.div>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold leading-tight text-white">{db.settings.name || t("AutoGarage Pro")}</p>
          <p className="truncate text-[11px] text-white/45">{t("Gestion de garage automobile")}</p>
        </div>
      </div>

      <div className="relative z-10 mx-5 mb-3 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />

      <nav className="sidebar-scroll relative z-10 flex-1 space-y-3 overflow-y-auto px-3 pb-4">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3.5 pb-1 pt-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white/35">
              {t(group.label)}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = page === item.key;
                const delay = 0.03 * idx++;
                return (
                  <motion.button
                    key={item.key}
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay, type: "spring", stiffness: 320, damping: 26 }}
                    onClick={() => { setPage(item.key); onNavigate?.(); }}
                    className={`group relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                      active ? "text-white" : "text-white/55 hover:text-white hover:bg-white/[0.06]"
                    }`}
                  >
                    {active && (
                      <>
                        <motion.span layoutId="nav-active"
                          className="absolute inset-0 rounded-xl bg-gradient-to-r from-white/20 to-white/[0.08] shadow-lift ring-1 ring-white/15 backdrop-blur-sm"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }} />
                        <motion.span layoutId="nav-bar"
                          className="absolute inset-y-1.5 start-0 w-1 rounded-full bg-accent-400"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }} />
                      </>
                    )}
                    <item.icon size={17}
                      className={`relative z-10 shrink-0 transition-transform group-hover:scale-110 ${active ? "text-accent-300" : ""}`} />
                    <span className="relative z-10">{t(item.label)}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="relative z-10 border-t border-white/10 p-3">
        <div className="mb-2 flex items-center gap-2.5 rounded-xl bg-white/[0.07] px-3 py-2.5 ring-1 ring-white/10">
          <div className="flex h-8 w-8 items-center justify-center rounded-full grad-accent text-xs font-bold text-white shadow-lift">
            {(currentUser?.name || "?").slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-white">{currentUser?.name}</p>
            <p className="text-[11px] text-white/40">{t(currentUser?.kind === "admin" ? "Administrateur" : "Employé")}</p>
          </div>
        </div>
        <motion.button whileTap={{ scale: 0.97 }} onClick={logout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-red-300 transition-colors hover:bg-red-500/15 hover:text-red-200 cursor-pointer">
          <LogOut size={17} />
          {t("Déconnexion")}
        </motion.button>
      </div>
    </div>
  );
}

export default function Layout({ page, setPage, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t } = useApp();
  const current = NAV.find((n) => n.key === page);

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <motion.aside
        initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 28 }}
        className="fixed inset-y-0 start-0 z-40 hidden w-[264px] lg:block"
      >
        <div className="h-full grad-sidebar shadow-lift">
          <SidebarContent page={page} setPage={setPage} />
        </div>
      </motion.aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/40 lg:hidden"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)} />
            <motion.aside
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="fixed inset-y-0 start-0 z-50 w-[264px] lg:hidden">
              <div className="h-full grad-sidebar">
                <SidebarContent page={page} setPage={setPage} onNavigate={() => setMobileOpen(false)} />
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="min-w-0 flex-1 lg:ms-[264px]">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-primary-100/60 bg-surface/80 px-4 py-3 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <button className="rounded-lg p-2 text-primary-700 hover:bg-primary-50 lg:hidden cursor-pointer"
              onClick={() => setMobileOpen(true)} aria-label="Menu">
              <Menu size={20} />
            </button>
            <motion.span key={page} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="text-sm font-semibold text-slate-500">
              {current ? t(current.label) : ""}
            </motion.span>
          </div>
          <div className="flex items-center gap-3">
            <SaveState />
            <LangSwitch />
          </div>
        </header>

        <main className="px-4 py-6 sm:px-8">
          {/* Keyed remount plays the entrance animation on every navigation.
              No exit animation = no AnimatePresence "wait" that can freeze mid-transition. */}
          <motion.div
            key={page}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
