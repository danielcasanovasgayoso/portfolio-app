import { Suspense } from "react";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import {
  Bot,
  Database,
  Download,
  EyeOff,
  Globe,
  Key,
  LineChart,
  Palette,
  Upload,
  User,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiKeyForm } from "@/components/settings/ApiKeyForm";
import { ThemeToggle } from "@/components/settings/ThemeToggle";
import { LanguageSwitcher } from "@/components/settings/LanguageSwitcher";
import { BenchmarkSelect } from "@/components/settings/BenchmarkSelect";
import { PrivacyToggle } from "@/components/portfolio";
import { DatabaseReset } from "@/components/settings/DatabaseReset";
import { ExportData } from "@/components/settings/ExportData";
import { ImportData } from "@/components/settings/ImportData";
import { McpAccess } from "@/components/settings/McpAccess";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  SettingRow,
  SettingSection,
} from "@/components/settings/SettingRow";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { getSettings } from "@/actions/settings";
import { listApiTokens } from "@/actions/api-tokens";
import { listOAuthGrants } from "@/actions/oauth";
import { mcpResourceUrl } from "@/lib/mcp/oauth-metadata";
import { requireAuth } from "@/lib/auth";
import { defaultBenchmark, getBenchmarkOptions } from "@/services/benchmark.service";

export default async function SettingsPage() {
  const user = await requireAuth();
  const t = await getTranslations("settings");
  const tAuth = await getTranslations("auth");

  return (
    <div className="min-h-screen pb-nav">
      <PageHeader title={t("title")} />

      <main className="mx-auto max-w-5xl space-y-6 px-4 md:px-8">
        {/* Account section — renders instantly */}
        <SettingSection title={t("account")}>
          <SettingRow
            icon={User}
            label={user.email}
            description={tAuth("signedIn")}
          >
            <LogoutButton variant="outline" />
          </SettingRow>
        </SettingSection>

        <Suspense fallback={<SettingsContentSkeleton />}>
          <SettingsContent userId={user.id} />
        </Suspense>
      </main>
    </div>
  );
}

async function SettingsContent({ userId }: { userId: string }) {
  const [settings, benchmarkOptions, t, apiTokens, oauthGrants, origin] = await Promise.all([
    getSettings(),
    getBenchmarkOptions(userId),
    getTranslations("settings"),
    listApiTokens(),
    listOAuthGrants(),
    requestOrigin(),
  ]);

  return (
    <>
      <SettingSection title={t("dataSources")}>
        <SettingRow
          icon={Key}
          label={t("apiConfig")}
          description="eodhd.com"
        >
          <ApiKeyForm type="primary" currentKey={settings.eodhdApiKey} />
        </SettingRow>
      </SettingSection>

      <SettingSection title={t("preferences")}>
        <SettingRow
          icon={Palette}
          label={t("appearance")}
          description={t("appearanceDesc")}
        >
          <ThemeToggle currentTheme={settings.theme} />
        </SettingRow>
        <SettingRow
          icon={Globe}
          label={t("language")}
          description={t("languageDesc")}
        >
          <LanguageSwitcher />
        </SettingRow>
        <SettingRow
          icon={LineChart}
          label={t("benchmark")}
          description={t("benchmarkDesc")}
        >
          <BenchmarkSelect
            currentIsin={settings.benchmarkIsin}
            defaultName={defaultBenchmark().name}
            options={benchmarkOptions.map(({ isin, name }) => ({ isin, name }))}
          />
        </SettingRow>
        <SettingRow
          icon={EyeOff}
          label={t("privacy")}
          description={t("privacyDesc")}
          right={<PrivacyToggle />}
        />
      </SettingSection>

      <SettingSection title={t("mcpSection")}>
        <SettingRow icon={Bot} label={t("mcpTitle")} description={t("mcpDesc")}>
          <McpAccess
            serverUrl={mcpResourceUrl(origin)}
            tokens={apiTokens}
            grants={oauthGrants.available ? oauthGrants.grants : null}
          />
        </SettingRow>
      </SettingSection>

      <SettingSection title={t("data")}>
        <SettingRow
          icon={Download}
          label={t("exportData")}
          description={t("exportDataDesc")}
          right={<ExportData />}
        />
        <SettingRow
          icon={Upload}
          label={t("importData")}
          description={t("importDataDesc")}
          right={<ImportData />}
        />
      </SettingSection>

      <SettingSection title={t("dangerZone")}>
        <SettingRow
          icon={Database}
          label={t("resetDatabase")}
          destructive
          right={<DatabaseReset />}
        />
      </SettingSection>
    </>
  );
}

/** Public origin of this deployment, as the browser reached it. */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function SettingsContentSkeleton() {
  return (
    <div className="space-y-6">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3 w-24 ml-2" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}
