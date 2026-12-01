"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Script from "next/script";
import { useLocale } from "@/components/providers/LocaleProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CAPTCHA_READY_CALLBACK,
  CAPTCHA_SIZE,
  CAPTCHA_SITEKEY,
  renderCaptcha,
  type CaptchaApi,
} from "@/lib/captcha";
import { isValidContactInput } from "@/lib/validation/contactValidation";

type ContactState = {
  status: "idle" | "success" | "error";
  messageKey?: "contactInvalid" | "contactCaptchaRequired" | "contactRateLimited" | "contactSendError";
};

type CaptchaWindow = Window & { hcaptcha?: CaptchaApi } & Partial<Record<typeof CAPTCHA_READY_CALLBACK, () => void>>;

const initialState: ContactState = { status: "idle" };
const accessKey = process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY;

function resetCaptcha() {
  (window as CaptchaWindow).hcaptcha?.reset();
}

export function ContactForm() {
  const { t } = useLocale();
  const [state, setState] = useState<ContactState>(initialState);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const ensureCaptchaRendered = useCallback(() => {
    // The provider script runs once; client-side navigation can remount this form.
    const widget = formRef.current?.querySelector<HTMLElement>(".h-captcha");
    renderCaptcha(widget, (window as CaptchaWindow).hcaptcha);
  }, []);

  useEffect(() => {
    // Web3Forms passes data-onload to hCaptcha's API; that callback is the only
    // reliable point where the explicitly rendered widget can be initialized.
    const captchaWindow = window as CaptchaWindow;
    captchaWindow[CAPTCHA_READY_CALLBACK] = ensureCaptchaRendered;
    ensureCaptchaRendered();
    return () => {
      delete captchaWindow[CAPTCHA_READY_CALLBACK];
    };
  }, [ensureCaptchaRendered]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();

    if (!form.checkValidity() || !isValidContactInput({ name, email, message })) {
      setState({ status: "error", messageKey: "contactInvalid" });
      return;
    }

    // Keep the existing honeypot behavior without forwarding bot submissions.
    if (data.get("website") || data.has("botcheck")) {
      form.reset();
      resetCaptcha();
      setState({ status: "success" });
      return;
    }

    const captchaToken = form.querySelector<HTMLTextAreaElement>('textarea[name="h-captcha-response"]')?.value.trim();
    if (!captchaToken) {
      setState({ status: "error", messageKey: "contactCaptchaRequired" });
      return;
    }

    if (!accessKey) {
      setState({ status: "error", messageKey: "contactSendError" });
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setState(initialState);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          access_key: accessKey,
          name,
          email,
          message,
          subject: "NeoFax contact message",
          botcheck: false,
          "h-captcha-response": captchaToken,
        }),
      });
      if (response.status === 429) {
        setState({ status: "error", messageKey: "contactRateLimited" });
      } else if (response.ok && (await response.json()).success === true) {
        formRef.current?.reset();
        setState({ status: "success" });
      } else {
        setState({ status: "error", messageKey: "contactSendError" });
      }
    } catch {
      setState({ status: "error", messageKey: "contactSendError" });
    } finally {
      window.clearTimeout(timeout);
      resetCaptcha();
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <Script src="https://web3forms.com/client/script.js" strategy="afterInteractive" onReady={ensureCaptchaRendered} />
      <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-5 rounded-2xl border border-border/70 bg-card/60 p-6 sm:p-8">
        <div className="flex flex-col gap-2">
          <label htmlFor="contact-name" className="text-sm font-medium">{t("name")}</label>
          <Input id="contact-name" name="name" autoComplete="name" required maxLength={100} className="h-11 px-3" />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="contact-email" className="text-sm font-medium">{t("email")}</label>
          <Input id="contact-email" name="email" type="email" autoComplete="email" required maxLength={254} className="h-11 px-3" />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="contact-message" className="text-sm font-medium">{t("contactMessage")}</label>
          <textarea
            id="contact-message"
            name="message"
            required
            minLength={1}
            maxLength={2000}
            rows={6}
            className="w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
          />
        </div>
        <div aria-hidden="true" className="sr-only">
          <label htmlFor="contact-website">Website</label>
          <input id="contact-website" type="text" name="website" autoComplete="off" tabIndex={-1} />
        </div>
        <input type="checkbox" name="botcheck" className="hidden" style={{ display: "none" }} tabIndex={-1} aria-hidden="true" />
        <div
          className="h-captcha contact-captcha mx-auto"
          data-captcha="true"
          data-sitekey={CAPTCHA_SITEKEY}
          data-size={CAPTCHA_SIZE}
          data-render="explicit"
          data-onload={CAPTCHA_READY_CALLBACK}
        />
        <p className="text-xs leading-relaxed text-muted-foreground">{t("contactSensitiveNote")}</p>
        <Button type="submit" disabled={pending} className="h-11 w-full sm:w-fit sm:px-8">
          {pending ? t("contactSending") : t("contactSend")}
        </Button>
        <p
          role={state.status === "error" ? "alert" : "status"}
          aria-live="polite"
          className={state.status === "error" ? "text-sm text-destructive" : "text-sm text-foreground"}
        >
          {state.status === "success" ? t("contactSuccess") : state.messageKey ? t(state.messageKey) : ""}
        </p>
      </form>
    </>
  );
}
