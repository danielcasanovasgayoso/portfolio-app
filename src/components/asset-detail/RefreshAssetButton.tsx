"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { SyncStatus } from "@/components/ui/sync-status";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { refreshSingleAssetPrice } from "@/actions/assets";

type Status = "idle" | "syncing" | "success" | "error";

interface RefreshAssetButtonProps {
  assetId: string;
}

export function RefreshAssetButton({ assetId }: RefreshAssetButtonProps) {
  const t = useTranslations("assetDetail");
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");

  const handleRefresh = useCallback(async () => {
    if (status === "syncing") return;

    setStatus("syncing");

    try {
      const result = await refreshSingleAssetPrice(assetId);

      if (result.success) {
        router.refresh();
        setStatus("success");
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }

    setTimeout(() => setStatus("idle"), 3000);
  }, [status, assetId, router]);

  return (
    <div className="flex items-center gap-2">
      {status === "success" && <SyncStatus tone="success">{t("synced")}</SyncStatus>}
      {status === "error" && <SyncStatus tone="error">{t("error")}</SyncStatus>}
      <Button
        variant="outline"
        size="icon-sm"
        onClick={handleRefresh}
        disabled={status === "syncing"}
        aria-label={t("refresh")}
      >
        <RefreshCw aria-hidden className={cn(status === "syncing" && "animate-spin")} />
      </Button>
    </div>
  );
}
