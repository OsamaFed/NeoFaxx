"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "motion/react";
import { Input } from "@/components/ui/input";
import { exceedsMax } from "@/lib/limits";
import { useLocale } from "@/components/providers/LocaleProvider";

export type NumericValue = number | "";

function cleanNumericText(raw: string, allowDecimal: boolean): string {
  if (!allowDecimal) return raw.replace(/[^0-9]/g, "");
  const [whole = "", ...rest] = raw.replace(/[^0-9.]/g, "").split(".");
  return rest.length ? `${whole}.${rest.join("")}` : whole;
}

function toNumericValue(text: string): NumericValue {
  return text === "" || text === "." ? "" : Number(text);
}

function valueToText(value: NumericValue): string {
  return value === "" ? "" : String(value);
}

export function NumericInput({
  id,
  name,
  value,
  onChange,
  allowDecimal = false,
  required = false,
  max,
}: {
  id: string;
  name?: string;
  value: NumericValue;
  onChange: (value: NumericValue) => void;
  allowDecimal?: boolean;
  required?: boolean;
  max?: number;
}) {
  // Local text mirrors what's on screen so intermediate states like "0." or
  // "1." aren't collapsed back to "0"/"1" while the user is still typing.
  const [text, setText] = useState(() => valueToText(value));

  const { t } = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);
  const wasBad = useRef(false);
  const reducedMotion = useReducedMotion();

  // Keep over-limit input visible for feedback; callers must block submission.
  const overLimit = max !== undefined && exceedsMax(value, max);

  useEffect(() => {
    if (toNumericValue(text) !== value) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setText(valueToText(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useEffect(() => {
    if (overLimit && !wasBad.current && !reducedMotion) {
      animate(inputRef.current, { x: [0, -8, 8, -6, 6, 0] }, { duration: 0.4 });
    }
    wasBad.current = overLimit;
  }, [overLimit, reducedMotion]);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const cleaned = cleanNumericText(e.target.value, allowDecimal);
    setText(cleaned);
    onChange(toNumericValue(cleaned));
  }

  return (
    <div className="flex w-full min-w-0 flex-col">
      <Input
        id={id}
        name={name}
        type="text"
        inputMode={allowDecimal ? "decimal" : "numeric"}
        value={text}
        onChange={handleChange}
        required={required}
        ref={inputRef}
        aria-invalid={overLimit || undefined}
      />
      {overLimit && max !== undefined && (
        <p role="alert" className="mt-1 text-sm text-destructive">
          {t("valueTooLarge", { max })}
        </p>
      )}
    </div>
  );
}
