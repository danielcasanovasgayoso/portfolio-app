"use client";

import { useState, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { importPortfolioData } from "@/actions/settings";
import { toast } from "@/lib/use-action-toast";
import { Upload, Loader2 } from "lucide-react";

export function ImportData() {
  const t = useTranslations("settings");
  const [isLoading, setIsLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.name.endsWith(".json")) {
      toast.error(t("selectJsonFile"));
      return;
    }

    setIsLoading(true);

    try {
      const text = await file.text();
      const response = await importPortfolioData(text);

      if (response.success && response.data) {
        const {
          assetsImported,
          transactionsImported,
          assetsSkipped,
          transactionsSkipped,
          cashMovementsImported,
          cashMovementsSkipped,
          propertiesImported,
          propertiesSkipped,
          personalImported,
          personalSkipped,
        } = response.data;
        toast.success(
          t("importSuccess", {
            assets: assetsImported,
            transactions: transactionsImported,
            cash: cashMovementsImported,
            properties: propertiesImported,
            assetsSkipped,
            transactionsSkipped,
            cashSkipped: cashMovementsSkipped,
            propertiesSkipped,
            personalImported,
            personalSkipped,
          }),
          // A summary with several figures takes longer to read.
          { duration: 12000 }
        );
      } else {
        toast.error(response.error || "Failed to import data");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to read file");
    } finally {
      setIsLoading(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <>
      <input
        type="file"
        accept=".json"
        onChange={handleFileSelect}
        ref={fileInputRef}
        className="hidden"
      />
      <Button
        variant="outline"
        size="sm"
        onClick={handleClick}
        disabled={isLoading}
        className="gap-2"
      >
        {isLoading ? <Loader2 className="animate-spin" /> : <Upload />}
        {t("importButton")}
      </Button>
    </>
  );
}
