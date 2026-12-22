import { Suspense } from "react";
import { SubPageHeader, SubPageMain } from "@/components/layout/PageHeader";
import { getTranslations } from "next-intl/server";
import { Notice } from "@/components/ui/notice";
import { GmailConnectCard, ImportWizard } from "@/components/import";
import { checkGmailConnection } from "@/actions/import";
import { requireAuth } from "@/lib/auth";

export async function generateMetadata() {
  const t = await getTranslations("meta");
  return {
    title: t("importTitle"),
    description: t("importDescription"),
  };
}

export default async function ImportPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  await requireAuth();
  const { error, success } = await searchParams;
  const t = await getTranslations("import");

  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeader
        title={t("title")}
        backHref="/investments"
        backLabel={t("goBack")}
      />

      <SubPageMain>
        {/* Status messages */}
        {error && (
          <Notice tone="error">{error}</Notice>
        )}
        {success && (
          <Notice tone="success">{success}</Notice>
        )}

        <Suspense
          fallback={
            <div className="h-48 animate-pulse rounded-xl bg-muted" />
          }
        >
          <ImportContent />
        </Suspense>
      </SubPageMain>
    </div>
  );
}

async function ImportContent() {
  const connectionResult = await checkGmailConnection();

  const isConnected = connectionResult.success
    ? connectionResult.data.connected
    : false;
  const canFetch = connectionResult.success
    ? connectionResult.data.canFetch
    : false;

  return (
    <>
      <GmailConnectCard isConnected={isConnected} canFetch={canFetch} />

      {isConnected && <ImportWizard canFetch={canFetch} />}
    </>
  );
}
