"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { subMonths } from "date-fns";
import { Loader2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Notice } from "@/components/ui/notice";
import { Label } from "@/components/ui/label";
import {
  fetchGmailTransactions,
  getImportPreview,
} from "@/actions/import";
import { useActionError } from "@/lib/use-action-error";
import type { ImportBatchSummary, ImportPreviewItem } from "@/types/import";

interface ImportStepFetchProps {
  canFetch: boolean;
  onComplete: (
    batchId: string,
    summary: ImportBatchSummary,
    items: ImportPreviewItem[]
  ) => void;
}

export function ImportStepFetch({ canFetch, onComplete }: ImportStepFetchProps) {
  const t = useTranslations("import");
  const translateError = useActionError();
  const [afterDate, setAfterDate] = useState<Date | undefined>(
    subMonths(new Date(), 3)
  );
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFetch = async () => {
    setIsFetching(true);
    setError(null);

    const result = await fetchGmailTransactions({
      afterDate,
      maxResults: 200,
    });

    if (!result.success) {
      setError(translateError(result));
      setIsFetching(false);
      return;
    }

    // Get preview items
    const previewResult = await getImportPreview(result.data.batchId);

    if (!previewResult.success) {
      setError(translateError(previewResult));
      setIsFetching(false);
      return;
    }

    setIsFetching(false);
    onComplete(result.data.batchId, result.data.summary, previewResult.data);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Download className="h-5 w-5" />
          {t("fetchEmails")}
        </CardTitle>
        <CardDescription>
          {t("fetchEmailsDesc")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!canFetch ? (
          <Notice tone="warning">{t("connectFirst")}</Notice>
        ) : (
          <>
            <div className="space-y-2">
              <Label>{t("afterDateLabel")}</Label>
              <DatePicker
                value={afterDate}
                onChange={setAfterDate}
                placeholder={t("allTime")}
                aria-label={t("afterDateLabel")}
                clearable
              />
              <p className="text-xs text-muted-foreground">
                {t("afterDateHelp")}
              </p>
            </div>

            {error && (
              <Notice tone="error">{error}</Notice>
            )}

            <Button
              onClick={handleFetch}
              disabled={isFetching}
              className="w-full"
            >
              {isFetching ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t("fetchingEmails")}
                </>
              ) : (
                <>
                  <Download className="mr-2 h-4 w-4" />
                  {t("fetchEmails")}
                </>
              )}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
