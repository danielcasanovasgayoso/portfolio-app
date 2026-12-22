"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { exportPortfolioData } from "@/actions/settings";
import { useActionError } from "@/lib/use-action-error";
import { toast } from "@/lib/use-action-toast";
import { Download, Loader2 } from "lucide-react";

export function ExportData() {
  const t = useTranslations("settings");
  const translateError = useActionError();
  const [isLoading, setIsLoading] = useState(false);

  const handleExport = async () => {
    setIsLoading(true);

    const result = await exportPortfolioData();

    if (result.success && result.data) {
      // Create and download file
      const blob = new Blob([result.data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `portfolio-export-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success(t("exportSuccess"));
    } else {
      toast.error(translateError({ error: result.error ?? "", code: result.code }));
    }

    setIsLoading(false);
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleExport}
      disabled={isLoading}
      className="gap-2"
    >
      {isLoading ? <Loader2 className="animate-spin" /> : <Download />}
      {t("exportButton")}
    </Button>
  );
}
