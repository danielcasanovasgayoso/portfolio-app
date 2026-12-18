import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Check, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { approveOAuthAuthorization, denyOAuthAuthorization } from "@/actions/oauth";

// Consent screen of Supabase Auth's OAuth 2.1 server. MCP clients that sign in
// with OAuth (claude.ai custom connectors) send the user here; the Supabase
// project's OAuth "authorization path" must point to /oauth/consent.

interface ConsentPageProps {
  searchParams: Promise<{ authorization_id?: string; error?: string }>;
}

export default async function OAuthConsentPage({ searchParams }: ConsentPageProps) {
  const t = await getTranslations("oauthConsent");
  const { authorization_id: authorizationId, error: decisionError } = await searchParams;

  if (!authorizationId) {
    return <ConsentMessage title={t("invalidTitle")} body={t("invalidBody")} />;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);

  if (error || !data) {
    return <ConsentMessage title={t("invalidTitle")} body={t("expiredBody")} />;
  }

  // Already consented to these scopes: Supabase hands back the redirect.
  if (!("authorization_id" in data)) {
    redirect(data.redirect_url);
  }

  const clientName = data.client.name || t("unknownClient");
  let redirectHost = data.redirect_uri;
  try {
    redirectHost = new URL(data.redirect_uri).host;
  } catch {
    // Show the raw value when it is not a URL.
  }

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <div className="mx-auto h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
          <ShieldCheck className="h-6 w-6 text-primary" />
        </div>
        <h2 className="text-xl font-semibold">{t("title", { client: clientName })}</h2>
        <p className="text-sm text-muted-foreground">
          {t("signedInAs", { email: data.user.email })}
        </p>
      </div>

      {decisionError && (
        <div className="p-3 text-sm text-destructive bg-destructive/10 rounded-lg border border-destructive/20">
          {t("decisionFailed")}
        </div>
      )}

      <div className="space-y-2 text-sm">
        <p className="font-medium">{t("willBeAbleTo")}</p>
        <ul className="space-y-1.5 text-muted-foreground">
          <li className="flex gap-2">
            <Check className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
            {t("permissionRead")}
          </li>
          <li className="flex gap-2">
            <Check className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
            {t("permissionWrite")}
          </li>
        </ul>
        <p className="text-xs text-muted-foreground pt-2">
          {t("redirectNotice", { host: redirectHost })}
        </p>
      </div>

      <div className="flex gap-2">
        <form action={denyOAuthAuthorization} className="flex-1">
          <input type="hidden" name="authorization_id" value={data.authorization_id} />
          <Button type="submit" variant="outline" className="w-full">
            <X className="h-4 w-4" />
            {t("deny")}
          </Button>
        </form>
        <form action={approveOAuthAuthorization} className="flex-1">
          <input type="hidden" name="authorization_id" value={data.authorization_id} />
          <Button type="submit" className="w-full">
            <Check className="h-4 w-4" />
            {t("approve")}
          </Button>
        </form>
      </div>
    </div>
  );
}

function ConsentMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="text-center space-y-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{body}</p>
    </div>
  );
}
