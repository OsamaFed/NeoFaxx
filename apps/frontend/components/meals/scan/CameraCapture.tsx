"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import NextImage from "next/image";
import { ScanText } from "lucide-react";
import { scanFoodImage, type ScanResult } from "@/actions/food";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/LocaleProvider";
import { translateServerError } from "@/lib/i18n/serverErrors";
import { ScanProgressSheet } from "@/components/meals/scan/ScanProgressSheet";
import { ScanGuide } from "@/components/meals/scan/ScanGuide";

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;
const SCAN_GUIDE_KEY = "neofax.scanGuideSeen";

function subscribeToNothing() {
  return () => {};
}

function getGuideSeenOnClient() {
  try {
    return window.localStorage.getItem(SCAN_GUIDE_KEY) === "1";
  } catch {
    return false;
  }
}

function getGuideSeenOnServer() {
  return false;
}

export function CameraCapture({ onScanned }: { onScanned: (result: ScanResult) => void }) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const libraryInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const guideSeen = useSyncExternalStore(subscribeToNothing, getGuideSeenOnClient, getGuideSeenOnServer);
  const [guideToggled, setGuideToggled] = useState<boolean | null>(null);
  const guideOpen = guideToggled ?? !guideSeen;
  const guideMarkedSeen = useRef(false);
  const [isPending, startTransition] = useTransition();
  const { t, locale } = useLocale();

  useEffect(() => {
    if (!guideOpen || guideMarkedSeen.current) return;
    guideMarkedSeen.current = true;
    try {
      window.localStorage.setItem(SCAN_GUIDE_KEY, "1");
    } catch {}
  }, [guideOpen]);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview]
  );

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError(null);

    try {
      const resizedBlob = await resizeImage(file, MAX_DIMENSION, JPEG_QUALITY);
      setPreview(URL.createObjectURL(resizedBlob));

      startTransition(async () => {
        const response = await scanFoodImage(resizedBlob);
        if (response.message || !response.data) {
          setError(translateServerError(locale, response.message, "unableToScanImage"));
          return;
        }
        onScanned(response.data);
      });
    } catch {
      setError(t("prepareImageError"));
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-dashed bg-muted/20 p-4">
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={libraryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex flex-col gap-1">
        <p className="font-medium">{t("scanNutritionLabel")}</p>
        <p className="text-sm text-muted-foreground">{t("scanNutritionDescription")}</p>
      </div>

      <div className="flex gap-2">
        <Button
          type="button"
          className="flex-1"
          onClick={() => cameraInputRef.current?.click()}
          disabled={isPending}
        >
          {isPending ? t("analyzing") : t("takePhoto")}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={() => libraryInputRef.current?.click()}
          disabled={isPending}
        >
          {t("chooseLibrary")}
        </Button>
      </div>

      {!isPending && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-center text-muted-foreground"
          aria-expanded={guideOpen}
          onClick={() => setGuideToggled(!guideOpen)}
        >
          <ScanText className="size-3.5" />
          {t("howToScan")}
        </Button>
      )}

      <ScanGuide open={guideOpen} onClose={() => setGuideToggled(false)} />

      {preview && (
        <div className="overflow-hidden rounded-lg border bg-background">
          <NextImage
            src={preview}
            alt={t("imagePreview")}
            width={1600}
            height={900}
            unoptimized
            className="max-h-64 w-full object-contain"
          />
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {preview && isPending && <ScanProgressSheet open imageSrc={preview} />}
    </div>
  );
}

function resizeImage(file: File, maxSize: number, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));

      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Canvas is unavailable"));
        return;
      }

      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(objectUrl);
          if (!blob) {
            reject(new Error("Image could not be encoded"));
            return;
          }
          resolve(blob);
        },
        "image/jpeg",
        quality
      );
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Image could not be decoded"));
    };

    image.src = objectUrl;
  });
}
