export const CAPTCHA_SITEKEY = "50b2fe65-b00b-4b9e-ad62-3ba471098be2";
export const CAPTCHA_READY_CALLBACK = "neoFaxCaptchaReady" as const;
export const CAPTCHA_SIZE = "normal" as const;

export type CaptchaContainer = Pick<HTMLElement, "querySelector">;

export type CaptchaApi = {
  render: (container: CaptchaContainer, params: { sitekey: string; size: typeof CAPTCHA_SIZE }) => number;
  reset: () => void;
};

export function renderCaptcha(
  container: CaptchaContainer | null | undefined,
  hcaptcha: CaptchaApi | undefined
): void {
  if (!container || !hcaptcha || container.querySelector("iframe")) return;

  hcaptcha.render(container, { sitekey: CAPTCHA_SITEKEY, size: CAPTCHA_SIZE });
}
