"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BrowserMultiFormatReader } from "@zxing/library";
import { lookupBarcode, type FoodMacros } from "@/actions/food";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLocale } from "@/components/providers/LocaleProvider";
import { translateServerError } from "@/lib/i18n/serverErrors";

export function BarcodeScanner({ onFound }: { onFound: (macros: FoodMacros) => void }) {
  const [barcode, setBarcode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const videoRef = useRef<HTMLVideoElement>(null);
  const codeReaderRef = useRef<BrowserMultiFormatReader | null>(null);
  const startTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { t, locale } = useLocale();

  function stopCamera() {
    if (codeReaderRef.current) {
      codeReaderRef.current.reset();
      codeReaderRef.current = null;
    }
    setCameraOpen(false);
  }

  useEffect(
    () => () => {
      if (startTimeoutRef.current) {
        clearTimeout(startTimeoutRef.current);
        startTimeoutRef.current = null;
      }
      stopCamera();
    },
    []
  );

  async function lookUp(value: string) {
    const result = await lookupBarcode(value);
    if (result.message || !result.data) {
      setError(translateServerError(locale, result.message, "unableToLoadBarcode"));
      return;
    }
    onFound(result.data);
  }

  async function startCamera() {
    setError(null);
    setCameraOpen(true);

    startTimeoutRef.current = setTimeout(async () => {
      if (!videoRef.current) return;
      try {
        const reader = new BrowserMultiFormatReader();
        codeReaderRef.current = reader;

        await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } } },
          videoRef.current,
          (result) => {
            if (result) {
              const value = result.getText();
              stopCamera();
              setBarcode(value);
              startTransition(() => {
                void lookUp(value);
              });
            }
          }
        );
      } catch {
        setError(t("cameraPermission"));
        stopCamera();
      }
    }, 50);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      await lookUp(barcode);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {cameraOpen && (
        <div className="flex flex-col gap-2">
          <video ref={videoRef} muted playsInline className="aspect-video w-full rounded-lg border object-cover" />
          <p className="text-sm text-muted-foreground">{t("pointAtBarcode")}</p>
          <Button type="button" variant="outline" onClick={stopCamera}>
            {t("stopCamera")}
          </Button>
        </div>
      )}
      {!cameraOpen && (
        <Button type="button" onClick={() => void startCamera()} disabled={isPending}>
          {t("openCamera")}
        </Button>
      )}
      <div className="border-t pt-3">
        <p className="mb-2 text-sm text-muted-foreground">{t("enterBarcode")}</p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="barcode">{t("barcodeNumber")}</Label>
            <Input
              id="barcode"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder={t("barcodePlaceholder")}
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={isPending || !barcode.trim()}>
            {isPending ? t("lookingUp") : t("lookUp")}
          </Button>
        </form>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
