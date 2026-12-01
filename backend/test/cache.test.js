import assert from "node:assert/strict";
import test from "node:test";

import {
  clearCache,
  clearUserCache,
  getCached,
  getOrSet,
  setCached,
} from "../src/utils/cache.js";

test("setCached stores a value and getCached returns it", () => {
  setCached(1, "goals", { calories: 2000 });
  assert.deepEqual(getCached(1, "goals"), { calories: 2000 });
});

test("getCached returns undefined for an unknown user", () => {
  assert.equal(getCached(999, "goals"), undefined);
});

test("getCached returns undefined for an unknown key", () => {
  setCached(2, "goals", { calories: 2000 });
  assert.equal(getCached(2, "other"), undefined);
});

test("cached entries expire once the ttl has passed", () => {
  setCached(3, "goals", { calories: 2000 }, -1);
  assert.equal(getCached(3, "goals"), undefined);
});

test("clearUserCache drops only the given user's entries", () => {
  setCached(4, "goals", { calories: 2000 });
  setCached(5, "goals", { calories: 3000 });

  clearUserCache(4);

  assert.equal(getCached(4, "goals"), undefined);
  assert.deepEqual(getCached(5, "goals"), { calories: 3000 });
});

test("clearCache empties every bucket", () => {
  setCached(6, "goals", { calories: 2000 });
  setCached(7, "goals", { calories: 3000 });

  clearCache();

  assert.equal(getCached(6, "goals"), undefined);
  assert.equal(getCached(7, "goals"), undefined);
});

test("getOrSet loads once then serves from cache", async () => {
  let calls = 0;
  const loader = async () => {
    calls += 1;
    return { calories: 2000 };
  };

  const first = await getOrSet(10, "goals", 60_000, loader);
  const second = await getOrSet(10, "goals", 60_000, loader);

  assert.deepEqual(first, { calories: 2000 });
  assert.deepEqual(second, { calories: 2000 });
  assert.equal(calls, 1);
});

test("getOrSet keeps users isolated from one another", async () => {
  const loadFor = (value) => async () => ({ calories: value });

  const a = await getOrSet(11, "goals", 60_000, loadFor(2000));
  const b = await getOrSet(12, "goals", 60_000, loadFor(3000));

  assert.deepEqual(a, { calories: 2000 });
  assert.deepEqual(b, { calories: 3000 });
  assert.deepEqual(await getOrSet(11, "goals", 60_000, loadFor(9999)), { calories: 2000 });
});

test("getOrSet re-runs the loader once the entry has expired", async () => {
  let calls = 0;
  const loader = async () => {
    calls += 1;
    return { calories: 2000 };
  };

  await getOrSet(13, "goals", -1, loader);
  await getOrSet(13, "goals", 60_000, loader);

  assert.equal(calls, 2);
});

test("getOrSet does not cache a loader failure", async () => {
  let calls = 0;
  const loader = async () => {
    calls += 1;
    if (calls === 1) throw new Error("User goals not found");
    return { calories: 2000 };
  };

  await assert.rejects(() => getOrSet(14, "goals", 60_000, loader), /User goals not found/);
  assert.equal(getCached(14, "goals"), undefined);

  const recovered = await getOrSet(14, "goals", 60_000, loader);
  assert.deepEqual(recovered, { calories: 2000 });
  assert.equal(calls, 2);
});

test("getOrSet caches falsy loader results", async () => {
  let calls = 0;
  const loader = async () => {
    calls += 1;
    return [];
  };

  assert.deepEqual(await getOrSet(15, "meals", 60_000, loader), []);
  assert.deepEqual(await getOrSet(15, "meals", 60_000, loader), []);
  assert.equal(calls, 1);
});

test("in-flight reads cannot repopulate after user invalidation", async () => {
  clearCache();
  let finish;
  const pending = getOrSet(90, "day", 60_000, () => new Promise((resolve) => { finish = resolve; }));
  await Promise.resolve();
  clearUserCache(90);
  finish("stale");
  assert.equal(await pending, "stale");
  assert.equal(getCached(90, "day"), undefined);
});

test("in-flight reads cannot repopulate after full cache clear", async () => {
  clearCache();
  let finish;
  const pending = getOrSet(91, "day", 60_000, () => new Promise((resolve) => { finish = resolve; }));
  await Promise.resolve();
  clearCache();
  finish("stale");
  assert.equal(await pending, "stale");
  assert.equal(getCached(91, "day"), undefined);
});

test("a single bucket does not grow without bound", () => {
  clearCache();

  for (let index = 0; index < 1200; index++) {
    setCached("__barcode__", `barcode-${index}`, { index }, 60_000);
  }

  assert.equal(getCached("__barcode__", "barcode-1199").index, 1199);
  assert.equal(getCached("__barcode__", "barcode-0"), undefined);

  clearCache();
});

test("evicting the oldest entry keeps the most recent one", () => {
  clearCache();

  for (let index = 0; index < 520; index++) {
    setCached(20, `key-${index}`, index, 1000 + index);
  }

  assert.equal(getCached(20, "key-519"), 519);
  assert.equal(getCached(20, "key-0"), undefined);

  clearCache();
});
