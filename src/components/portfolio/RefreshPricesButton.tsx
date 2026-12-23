"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { SyncStatus } from "@/components/ui/sync-status";
import { AlertCircle, Check, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SSEEvent } from "@/types/price-refresh";

type Status = "idle" | "syncing" | "success" | "error";

export function RefreshPricesButton() {
  const t = useTranslations("portfolio");
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState({ updated: 0, total: 0 });
  const eventSourceRef = useRef<EventSource | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clean up EventSource and timers on unmount
  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  const debouncedRefresh = useCallback(() => {
    if (refreshTimerRef.current) return;
    refreshTimerRef.current = setTimeout(() => {
      router.refresh();
      refreshTimerRef.current = null;
    }, 500);
  }, [router]);

  const handleRefresh = useCallback(() => {
    if (status === "syncing") return;

    setStatus("syncing");
    setProgress({ updated: 0, total: 0 });

    const es = new EventSource("/api/prices/refresh/stream");
    eventSourceRef.current = es;

    es.onmessage = (event) => {
      const data: SSEEvent = JSON.parse(event.data);

      switch (data.type) {
        case "start":
          setProgress((prev) => ({ ...prev, total: data.total }));
          break;

        case "price_updated":
          setProgress((prev) => ({ ...prev, updated: prev.updated + 1 }));
          debouncedRefresh();
          break;

        case "price_error":
          setProgress((prev) => ({ ...prev, updated: prev.updated + 1 }));
          break;

        case "done":
          es.close();
          eventSourceRef.current = null;
          // Cancel any pending debounced refresh so only one router.refresh()
          // fires after the stream completes, avoiding a race in React's
          // concurrent renderer where the second call can cancel the first.
          if (refreshTimerRef.current) {
            clearTimeout(refreshTimerRef.current);
            refreshTimerRef.current = null;
          }
          router.refresh();
          setStatus(data.errors > 0 && data.updated === 0 ? "error" : "success");
          statusTimerRef.current = setTimeout(() => setStatus("idle"), 5000);
          break;
      }
    };

    es.onerror = () => {
      es.close();
      eventSourceRef.current = null;
      setStatus("error");
      statusTimerRef.current = setTimeout(() => setStatus("idle"), 5000);
    };
  }, [status, router, debouncedRefresh]);

  const OutcomeIcon =
    status === "success" ? Check : status === "error" ? AlertCircle : null;

  return (
    <div className="flex items-center gap-2">
      {/* On phones the text does not fit beside the page title: the button
          shows the outcome instead, and the text is left to screen readers. */}
      {status === "syncing" && progress.total > 0 && (
        <SyncStatus tone="progress" className="hidden sm:flex">
          {t("updatingCount", { updated: progress.updated, total: progress.total })}
        </SyncStatus>
      )}
      {status === "success" && (
        <SyncStatus tone="success" className="max-sm:sr-only">
          {t("synced")}
        </SyncStatus>
      )}
      {status === "error" && (
        <SyncStatus tone="error" className="max-sm:sr-only">
          {t("error")}
        </SyncStatus>
      )}

      {/* Matches the sibling add button: size-10 rounded-md, size-5 icon */}
      <Button
        variant="outline"
        size="icon"
        onClick={handleRefresh}
        disabled={status === "syncing"}
        aria-label={
          status === "syncing"
            ? progress.total > 0
              ? t("updatingCount", { updated: progress.updated, total: progress.total })
              : t("syncing")
            : t("refresh")
        }
        className={cn(
          "size-10 rounded-md border-border transition-all duration-300",
          "hover:border-primary/50 hover:bg-primary/5 hover:text-primary-text",
          status === "syncing" && "border-primary bg-primary/10 text-primary-text",
          status === "success" && "max-sm:bg-gain-muted max-sm:text-gain",
          status === "error" && "max-sm:bg-loss-muted max-sm:text-loss"
        )}
      >
        {OutcomeIcon && <OutcomeIcon aria-hidden="true" className="size-5 sm:hidden" />}
        <RefreshCw
          aria-hidden="true"
          className={cn(
            "size-5",
            status === "syncing" && "animate-spin",
            OutcomeIcon && "max-sm:hidden"
          )}
        />
      </Button>
    </div>
  );
}
