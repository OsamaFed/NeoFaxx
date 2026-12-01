import assert from "node:assert/strict";
import test from "node:test";

import {
  CAPTCHA_SITEKEY,
  CAPTCHA_SIZE,
  renderCaptcha,
  type CaptchaApi,
  type CaptchaContainer,
} from "../lib/captcha.ts";

type RenderCall = {
  container: CaptchaContainer;
  params: { sitekey: string; size: typeof CAPTCHA_SIZE };
};

function fakeContainer(rendered: boolean): CaptchaContainer {
  return {
    querySelector(selector: string) {
      return rendered && selector === "iframe" ? ({} as Element) : null;
    },
  };
}

test("hCaptcha is explicitly rendered as the small rectangular widget", () => {
  const calls: RenderCall[] = [];
  const api: CaptchaApi = {
    render(container, params) {
      calls.push({ container, params });
      return 1;
    },
    reset() {},
  };
  const container = fakeContainer(false);

  renderCaptcha(container, api);

  assert.deepEqual(calls, [{ container, params: { sitekey: CAPTCHA_SITEKEY, size: "normal" } }]);
});

test("an already rendered hCaptcha widget is not rendered twice", () => {
  let renders = 0;
  const api: CaptchaApi = {
    render() {
      renders += 1;
      return 1;
    },
    reset() {},
  };

  renderCaptcha(fakeContainer(true), api);
  renderCaptcha(null, api);
  renderCaptcha(fakeContainer(false), undefined);

  assert.equal(renders, 0);
});
