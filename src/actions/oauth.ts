"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-utils";

// Consent decisions for Supabase Auth's OAuth 2.1 server: an MCP client (for
// example a claude.ai connector) asked to access the user's data, and the
// user approves or denies it on /oauth/consent.

async function decide(formData: FormData, approve: boolean): Promise<never> {
  const authorizationId = formData.get("authorization_id");
  if (typeof authorizationId !== "string" || !authorizationId) {
    redirect("/oauth/consent?error=missing_authorization");
  }

  const supabase = await createClient();
  const { data, error } = approve
    ? await supabase.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
    : await supabase.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });

  if (error || !data?.redirect_url) {
    console.error("[oauth] Consent decision failed:", error?.message);
    redirect(
      `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}&error=decision_failed`
    );
  }

  // Back to the client's redirect URI with the code (or access_denied).
  redirect(data.redirect_url);
}

export async function approveOAuthAuthorization(formData: FormData): Promise<void> {
  await decide(formData, true);
}

export async function denyOAuthAuthorization(formData: FormData): Promise<void> {
  await decide(formData, false);
}

export interface OAuthGrantSummary {
  clientId: string;
  clientName: string;
  grantedAt: string;
}

/**
 * Apps the user has authorized through OAuth. `available` is false when the
 * Supabase project does not have the OAuth server enabled.
 */
export async function listOAuthGrants(): Promise<{
  available: boolean;
  grants: OAuthGrantSummary[];
}> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.oauth.listGrants();
    if (error || !data) return { available: false, grants: [] };
    return {
      available: true,
      grants: data.map((g) => ({
        clientId: g.client.id,
        clientName: g.client.name || g.client.id,
        grantedAt: g.granted_at,
      })),
    };
  } catch {
    return { available: false, grants: [] };
  }
}

/** Revokes an app's OAuth access: its refresh tokens stop working. */
export async function revokeOAuthGrant(
  clientId: string
): Promise<ActionResult<{ clientId: string }>> {
  const supabase = await createClient();
  const { error } = await supabase.auth.oauth.revokeGrant({ clientId });
  if (error) {
    console.error("[oauth] Failed to revoke grant:", error.message);
    return { success: false, error: "Failed to revoke access", code: "OPERATION_FAILED" };
  }
  revalidatePath("/settings");
  return { success: true, data: { clientId } };
}
