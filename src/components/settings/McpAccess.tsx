"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Copy, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createApiToken,
  revokeApiToken,
  type ApiTokenSummary,
} from "@/actions/api-tokens";
import { revokeOAuthGrant, type OAuthGrantSummary } from "@/actions/oauth";
import { useActionError } from "@/lib/use-action-error";
import { useFormatters } from "@/lib/use-formatters";
import { toast } from "@/lib/use-action-toast";

interface McpAccessProps {
  serverUrl: string;
  tokens: ApiTokenSummary[];
  /** null when the Supabase OAuth server is not enabled. */
  grants: OAuthGrantSummary[] | null;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const t = useTranslations("settings");
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={copy} aria-label={label}>
      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      <span className="sr-only sm:not-sr-only">{copied ? t("mcpCopied") : t("mcpCopy")}</span>
    </Button>
  );
}

function CodeLine({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <code className="flex-1 min-w-0 truncate rounded-md bg-muted px-2.5 py-2 text-xs font-mono">
        {value}
      </code>
      <CopyButton value={value} label={label} />
    </div>
  );
}

export function McpAccess({ serverUrl, tokens, grants }: McpAccessProps) {
  const t = useTranslations("settings");
  const translateError = useActionError();
  const { formatDate } = useFormatters();
  const router = useRouter();
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    const result = await createApiToken(name.trim());
    setCreating(false);
    if (result.success) {
      setSecret(result.data.secret);
      setName("");
      router.refresh();
    } else {
      toast.error(translateError(result));
    }
  };

  const handleRevokeToken = async (token: ApiTokenSummary) => {
    if (!window.confirm(t("mcpRevokeConfirm", { name: token.name }))) return;
    setBusyId(token.id);
    const result = await revokeApiToken(token.id);
    setBusyId(null);
    if (result.success) router.refresh();
    else toast.error(translateError(result));
  };

  const handleRevokeGrant = async (grant: OAuthGrantSummary) => {
    if (!window.confirm(t("mcpRevokeConfirm", { name: grant.clientName }))) return;
    setBusyId(grant.clientId);
    const result = await revokeOAuthGrant(grant.clientId);
    setBusyId(null);
    if (result.success) router.refresh();
    else toast.error(translateError(result));
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">{t("mcpServerUrl")}</p>
        <CodeLine value={serverUrl} label={t("mcpServerUrl")} />
        <p className="text-xs text-muted-foreground">{t("mcpConnectorHelp")}</p>
      </div>

      {grants && grants.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">{t("mcpConnectedApps")}</p>
          <ul className="divide-y divide-border/60 rounded-md border border-border/60">
            {grants.map((grant) => (
              <li key={grant.clientId} className="flex items-center gap-3 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{grant.clientName}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("mcpGrantedOn", { date: formatDate(grant.grantedAt) })}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRevokeGrant(grant)}
                  disabled={busyId === grant.clientId}
                  aria-label={t("mcpRevoke")}
                >
                  {busyId === grant.clientId ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4 text-destructive" />
                  )}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">{t("mcpTokens")}</p>

        {secret && (
          <div className="space-y-2 rounded-md border border-primary/40 bg-primary/5 p-3">
            <p className="text-xs font-medium">{t("mcpTokenCreated")}</p>
            <CodeLine value={secret} label={t("mcpTokens")} />
            <p className="text-xs text-muted-foreground pt-1">{t("mcpClaudeCode")}</p>
            <CodeLine
              value={`claude mcp add --transport http portfolio ${serverUrl} --header "Authorization: Bearer ${secret}"`}
              label={t("mcpClaudeCode")}
            />
          </div>
        )}

        {tokens.length > 0 ? (
          <ul className="divide-y divide-border/60 rounded-md border border-border/60">
            {tokens.map((token) => (
              <li key={token.id} className="flex items-center gap-3 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">
                    {token.name}{" "}
                    <span className="font-mono text-xs text-muted-foreground">
                      {token.tokenPrefix}…
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("mcpCreated", { date: formatDate(token.createdAt) })} ·{" "}
                    {token.lastUsedAt
                      ? t("mcpLastUsed", { date: formatDate(token.lastUsedAt) })
                      : t("mcpNeverUsed")}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRevokeToken(token)}
                  disabled={busyId === token.id}
                  aria-label={t("mcpRevoke")}
                >
                  {busyId === token.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4 text-destructive" />
                  )}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">{t("mcpNoTokens")}</p>
        )}

        <form onSubmit={handleCreate} className="flex gap-2 pt-1">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("mcpTokenNamePlaceholder")}
            maxLength={60}
            className="flex-1 h-9"
            aria-label={t("mcpTokenName")}
          />
          <Button type="submit" size="sm" disabled={creating || !name.trim()}>
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {t("mcpCreateToken")}
          </Button>
        </form>
      </div>
    </div>
  );
}
