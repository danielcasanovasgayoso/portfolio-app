"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Copy, Check } from "lucide-react";

export function CopyTickerButton({ ticker }: { ticker: string }) {
  const t = useTranslations("assetDetail");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(ticker);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={handleCopy}
      type="button"
      className="-my-2 inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      aria-label={t("copyTicker")}
    >
      {copied ? <Check className="h-4 w-4 text-gain" /> : <Copy className="h-4 w-4" />}
    </button>
  );
}
