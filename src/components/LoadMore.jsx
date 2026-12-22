import { useEffect, useRef, useState } from "react";
import { useApp } from "../context";

const PAGE_SIZE = 50;

/**
 * Affiche une longue liste par tranches de 50.
 *
 * Seul l'affichage est découpé : les filtres, la recherche et les totaux
 * continuent de porter sur la liste entière. `resetKey` décrit les filtres en
 * cours ; quand il change on repart du début, alors qu'une simple
 * synchronisation des données garde la position de lecture.
 */
export function useLoadMore(list, resetKey) {
  const [state, setState] = useState({ key: resetKey, count: PAGE_SIZE });
  const count = state.key === resetKey ? state.count : PAGE_SIZE;
  return {
    visible: list.slice(0, count),
    loadMore: {
      shown: Math.min(count, list.length),
      total: list.length,
      onMore: () => setState({ key: resetKey, count: count + PAGE_SIZE }),
    },
  };
}

/** Repère placé sous la liste : l'approcher en défilant charge la suite. */
export default function LoadMore({ shown, total, onMore }) {
  const { t } = useApp();
  const ref = useRef(null);
  const more = useRef(onMore);
  more.current = onMore;
  const done = shown >= total;

  // Réinstallé après chaque tranche : si le repère est encore visible (grand
  // écran, défilement rapide), l'observateur le signale de nouveau.
  useEffect(() => {
    if (done || !ref.current) return;
    const io = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) more.current(); },
      { rootMargin: "600px 0px" },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [shown, done]);

  if (total <= PAGE_SIZE) return null;
  return (
    <p ref={ref} className="py-5 text-center text-xs text-slate-400">
      {t("Affichés")} : <span className="font-mono font-semibold">{shown} / {total}</span>
    </p>
  );
}
