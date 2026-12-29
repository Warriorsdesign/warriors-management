import { mutate as globalMutate } from "swr";
import { apiFetch } from "@/lib/api/client";

/**
 * Déconnexion côté client : supprime le cookie de session, vide le cache SWR
 * puis recharge complètement la page de connexion.
 */
export async function logout(): Promise<void> {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } finally {
    await globalMutate(() => true, undefined, { revalidate: false });
    window.location.href = "/login?loggedOut=1";
  }
}
