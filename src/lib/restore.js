// ===== Reprise des données venues d'un autre projet Supabase =====
//
// Supabase remet deux fichiers distincts quand on quitte un projet :
//
//   <ref>.storage.zip   les FICHIERS (logos, photos, inventaires) — aucune table
//   *.backup.gz / .sql  la BASE (clients, ventes, stock…) — aucun fichier
//
// `restoreStorageZip()` renvoie le premier dans les buckets du projet courant ;
// `parseDump()` transforme le second en document que l'interface sait restaurer,
// exactement comme une sauvegarde JSON.

import { supabase, SUPABASE_URL, publicUrl } from "./supabase.js";
import { composeDoc, INV_BUCKET, INV_PATH } from "./remote.js";
import { JSON_COLS, BOOL_COLS } from "./mapping.js";

const BUCKETS = ["logos", "products", "workers", "documents"];

const TYPES = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  svg: "image/svg+xml", json: "application/json", pdf: "application/pdf",
};
const typeOf = (path) => TYPES[path.split(".").pop().toLowerCase()] || "application/octet-stream";

const inflate = async (bytes, format) =>
  new Uint8Array(await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format))
  ).arrayBuffer());

// ----------------------------------------------------------------------- zip

/** Sommaire placé en fin d'archive, ou `null` si le fichier est coupé avant. */
function readDirectory(bytes, view) {
  let end = bytes.length - 22;
  const stop = Math.max(0, end - 65535);
  while (end >= stop && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop) return null;

  const entries = [];
  let p = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) return null;
    const nameLen = view.getUint16(p + 28, true);
    const local = view.getUint32(p + 42, true);
    if (local + 30 > bytes.length) return null;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const size = view.getUint32(p + 20, true);
    entries.push({
      name: new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen)),
      method: view.getUint16(p + 10, true),
      full: view.getUint32(p + 24, true),
      data: start + size <= bytes.length ? bytes.subarray(start, start + size) : null,
    });
    p += 46 + nameLen + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
  }
  return entries;
}

/**
 * Archive coupée (téléchargement interrompu) : le sommaire manque, on relit les
 * fichiers un à un depuis le début. Supabase écrit les tailles APRÈS chaque
 * fichier ; un marqueur n'est retenu que si la taille qu'il annonce correspond
 * à la distance parcourue. Un fichier sans fin a `data: null`.
 */
function scanEntries(bytes, view) {
  const entries = [];
  let p = 0;
  while (p + 30 <= bytes.length && view.getUint32(p, true) === 0x04034b50) {
    const flags = view.getUint16(p + 6, true);
    const nameLen = view.getUint16(p + 26, true);
    const start = p + 30 + nameLen + view.getUint16(p + 28, true);
    const entry = {
      name: new TextDecoder().decode(bytes.subarray(p + 30, p + 30 + nameLen)),
      method: view.getUint16(p + 8, true),
      full: view.getUint32(p + 22, true),
      data: null,
    };
    entries.push(entry);

    if (!(flags & 8)) {
      const end = start + view.getUint32(p + 18, true);
      if (end > bytes.length) return entries;
      entry.data = bytes.subarray(start, end);
      p = end;
      continue;
    }
    let q = start;
    for (; q + 16 <= bytes.length; q++) {
      if (bytes[q] === 0x50 && view.getUint32(q, true) === 0x08074b50 &&
          view.getUint32(q + 8, true) === q - start) break;
    }
    if (q + 16 > bytes.length) return entries;
    entry.full = view.getUint32(q + 12, true);
    entry.data = bytes.subarray(start, q);
    p = q + 16;
  }
  return entries;
}

/** Contenu d'une archive : `{ files: [{ name, bytes }], damaged: [noms], truncated }`. */
export async function readZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 30 || view.getUint32(0, true) !== 0x04034b50) {
    throw new Error("Fichier de sauvegarde invalide");
  }
  const directory = readDirectory(bytes, view);
  const files = [];
  const damaged = [];
  for (const e of directory || scanEntries(bytes, view)) {
    if (e.name.endsWith("/")) continue;
    try {
      if (!e.data || (e.method !== 0 && e.method !== 8)) throw new Error("illisible");
      const out = e.method === 8 ? await inflate(e.data, "deflate-raw") : e.data;
      if (out.length !== e.full) throw new Error("incomplet");
      files.push({ name: e.name, bytes: out });
    } catch {
      damaged.push(e.name);
    }
  }
  return { files, damaged, truncated: !directory };
}

/** « <ref>/logos/x.png » ou « logos/x.png » -> { bucket, path }. */
function target(name) {
  const parts = name.split("/").filter(Boolean);
  const at = BUCKETS.includes(parts[0]) ? 0 : BUCKETS.includes(parts[1]) ? 1 : -1;
  if (at < 0 || parts.length < at + 2) return null;
  return { bucket: parts[at], path: parts.slice(at + 1).join("/") };
}

/**
 * Renvoie les fichiers de l'archive dans les buckets du projet, au même chemin.
 * Les inventaires sont fusionnés avec ceux déjà enregistrés : à identifiant
 * égal, c'est la version actuelle de l'application qui est gardée.
 */
export async function restoreStorageZip(bytes, inventaires = []) {
  const { files, damaged, truncated } = await readZip(bytes);
  const report = { restored: [], failed: [], damaged, truncated, logo: "" };

  for (const file of files) {
    const to = target(file.name);
    if (!to || to.path.endsWith(".emptyFolderPlaceholder")) continue;
    let body = file.bytes;
    try {
      if (to.bucket === INV_BUCKET && to.path === INV_PATH) {
        const old = JSON.parse(new TextDecoder().decode(body));
        if (!Array.isArray(old)) throw new Error("format inattendu");
        const known = new Set(inventaires.map((x) => x.id));
        body = JSON.stringify([...inventaires, ...old.filter((x) => !known.has(x.id))]);
      }
      const type = typeOf(to.path);
      const { error } = await supabase.storage.from(to.bucket)
        .upload(to.path, new Blob([body], { type }), {
          upsert: true, contentType: type,
          cacheControl: to.bucket === "documents" ? "0" : "31536000",
        });
      if (error) throw new Error(error.message);
      report.restored.push(file.name);
      // Les noms sont horodatés : le plus grand est le logo le plus récent.
      if (to.bucket === "logos" && to.path > report.logo) report.logo = to.path;
    } catch (err) {
      report.failed.push(`${file.name} : ${err.message || err}`);
    }
  }
  if (report.logo) report.logo = publicUrl("logos", report.logo);
  return report;
}

// ---------------------------------------------------------------- base (SQL)

const ESCAPES = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };
const unescapeCopy = (v) => v.replace(/\\(.)/g, (_, c) => ESCAPES[c] ?? c);

const readField = (col, raw) => {
  if (raw === "\\N") return null;
  const v = unescapeCopy(raw);
  if (JSON_COLS.has(col)) return JSON.parse(v);
  if (BOOL_COLS.has(col)) return v === "t";
  return v;
};

/** Export `pg_dump` en texte -> document de l'application. */
export async function parseDump(bytes) {
  const raw = bytes[0] === 0x1f && bytes[1] === 0x8b ? await inflate(bytes, "gzip") : bytes;
  const text = new TextDecoder().decode(raw);
  const tables = {};
  const header = /^COPY "?public"?\."?(\w+)"? \(([^)]*)\) FROM stdin;\r?$/gm;
  for (let m; (m = header.exec(text)); ) {
    const cols = m[2].split(",").map((c) => c.trim().replace(/"/g, ""));
    const rows = [];
    let p = header.lastIndex + 1;
    for (;;) {
      const eol = text.indexOf("\n", p);
      // Sans « \. » final, le fichier est coupé : mieux vaut ne rien restaurer
      // que remplacer la base par une moitié de table.
      if (eol < 0 && text.slice(p).trimEnd() !== "\\.") {
        throw new Error("Fichier de sauvegarde incomplet");
      }
      const line = text.slice(p, eol < 0 ? text.length : eol).replace(/\r$/, "");
      p = eol < 0 ? text.length : eol + 1;
      if (line === "\\.") break;
      const cells = line.split("\t");
      rows.push(Object.fromEntries(cols.map((c, i) => [c, readField(c, cells[i])])));
    }
    tables[m[1]] = rows;
    header.lastIndex = p;
  }
  if (!tables.clients || !tables.repairs || !tables.products) {
    throw new Error("Fichier de sauvegarde invalide");
  }
  const byRank = (a, b) => (Number(a.position) || 0) - (Number(b.position) || 0);
  return composeDoc(
    async (table) => [...(tables[table] || [])].sort(byRank),
    tables.settings?.[0], tables.counters?.[0],
  );
}

// ------------------------------------------------------ adaptation au projet

/**
 * Rend un document restaurable sur le projet courant :
 *   - les images pointent vers le stockage de ce projet, plus vers l'ancien ;
 *   - un employé n'est plus rattaché à un compte qui n'existe pas ici (la base
 *     refuserait sa fiche) : son accès se recrée depuis « Employés ».
 */
export async function adaptToProject(doc) {
  const out = JSON.parse(JSON.stringify(doc).replace(
    /https:\/\/[a-z0-9]+\.supabase\.co(?=\/storage\/v1\/object\/public\/)/g, SUPABASE_URL
  ));
  const { data, error } = await supabase.from("profiles").select("id");
  if (error) throw new Error(error.message);
  const known = new Set(data.map((p) => p.id));
  let detached = 0;
  for (const w of out.workers || []) {
    if (w.userId && !known.has(w.userId)) { w.userId = ""; detached++; }
  }
  return { doc: out, detached };
}
