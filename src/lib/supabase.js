// ===== Connexion au projet Supabase =====
//
// Les identifiants sont ceux d'un client public (clé « anon ») : ils sont
// destinés à être embarqués dans le bundle. Ce qui protège réellement les
// données, ce sont les politiques RLS de `supabase/schema.sql`, pas le secret
// de cette clé. Un `.env` local peut les remplacer pour pointer un autre projet.

import { createClient } from "@supabase/supabase-js";

const env = import.meta.env || {};

export const SUPABASE_URL =
  env.VITE_SUPABASE_URL || "https://ysanagyildgsnxrtewdz.supabase.co";

export const SUPABASE_ANON_KEY =
  env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlzYW5hZ3lpbGRnc254cnRld2R6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzgxOTEsImV4cCI6MjExMzUxNDE5MX0.q-HQSeIntVevUMUe6kbGMTyUiVBEuIV5RURC2Zmh1Yc";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    // Une session appartient à un projet : la clé le nomme, pour qu'un poste
    // resté connecté à l'ancien projet n'envoie pas un jeton refusé par celui-ci.
    storageKey: `garage_auth_${new URL(SUPABASE_URL).hostname.split(".")[0]}`,
  },
});

// ---- stockage de fichiers ----

/** URL publique d'un objet des buckets `logos` / `products` / `workers`. */
export const publicUrl = (bucket, path) =>
  path ? supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl : "";

const slug = (name = "") =>
  name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(-60) || "fichier";

/**
 * Envoie une image dans un bucket et renvoie son URL publique.
 * Le chemin porte un horodatage : remplacer un logo n'écrase pas l'ancien
 * fichier encore référencé par une facture déjà imprimée.
 */
export async function uploadImage(bucket, file, folder = "") {
  const path = `${folder ? `${folder}/` : ""}${Date.now()}-${slug(file.name)}`;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { cacheControl: "31536000", upsert: false });
  if (error) throw new Error(error.message);
  return { path, url: publicUrl(bucket, path) };
}
