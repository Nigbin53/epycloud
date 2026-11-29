import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const scripts = ["sync-decide", "tg-sync"].map((script) =>
  readFileSync(new URL(`../miniapp-src/${script}.js`, import.meta.url), "utf8")
);
const key = "gym_redesign_app_v1";
const metaKey = "gym_sync_meta_v1";
const readyKey = "gym_sync_ready_v1";
const user = 42;
const oldRevision = "2025-01-01T00:00:00Z";
const newRevision = "2025-01-02T00:00:00Z";
const initial = { m: [{ id: "fixture", img: "", cover: "" }] };
const photographed = {
  m: [{
    id: "fixture",
    img: "data:image/jpeg;base64,YQ==",
    cover: "data:image/jpeg;base64,Yg==",
    otherPhotos: { img: "data:image/jpeg;base64,Yw==" },
  }],
};
const tick = () => new Promise((resolve) => setImmediate(resolve));
const response = (payload) => ({ ok: true, status: 200, json: async () => payload });

function device({ fetch, ready = "ok", initData = "fixture" }) {
  class Storage {
    data = new Map();
    getItem(key) { return this.data.get(key) ?? null; }
    setItem(key, value) { this.data.set(key, String(value)); }
  }

  const observers = new Set();
  class MutationObserver {
    constructor(callback) { this.callback = callback; }
    observe(element, options) {
      if (options.attributeFilter.includes("inert")) observers.add(this.callback);
    }
    disconnect() { observers.delete(this.callback); }
  }
  class HTMLAnchorElement { click() {} }

  const events = new Map();
  let editor = false;
  let reloads = 0;
  const localStorage = new Storage();
  const sessionStorage = new Storage();
  localStorage.setItem(key, JSON.stringify(initial));
  localStorage.setItem(metaKey, JSON.stringify({ user, updated_at: oldRevision, dirty: false }));
  sessionStorage.setItem(readyKey, ready);
  const window = {
    Telegram: {
      WebApp: {
        initData,
        initDataUnsafe: { user: { id: user } },
        onEvent(name, callback) { events.set(name, callback); },
      },
    },
    GYM_CONFIG: { API_BASE: "https://example.test" },
    localStorage,
    addEventListener(name, callback) { events.set(name, callback); },
  };
  const document = {
    visibilityState: "visible",
    documentElement: { dataset: {}, style: { setProperty() {} }, classList: { add() {} } },
    addEventListener(name, callback) { events.set(name, callback); },
    querySelector() { return editor; },
  };
  runInNewContext(scripts.join("\n"), {
    window, document, localStorage, sessionStorage, Storage, MutationObserver, HTMLAnchorElement,
    fetch, setTimeout() {}, clearTimeout() {},
    location: { reload() { reloads++; } },
  });

  return {
    save(state) { localStorage.setItem(key, JSON.stringify(state)); },
    state() { return JSON.parse(localStorage.getItem(key)); },
    metadata() { return JSON.parse(localStorage.getItem(metaKey)); },
    ready() { return sessionStorage.getItem(readyKey); },
    reloads() { return reloads; },
    event(name) { events.get(name)?.(); },
    editor(open) {
      editor = open;
      for (const callback of [...observers]) callback();
    },
  };
}

test("photos saved on one device appear when the second device returns to the mini app", async () => {
  let remote = { state: initial, updated_at: oldRevision };
  const requests = [];
  const fetch = async (url, options) => {
    requests.push(options);
    if (options.method === "PUT") {
      remote = { state: JSON.parse(options.body).state, updated_at: newRevision };
    }
    return response(remote);
  };
  const mac = device({ fetch });
  const iphone = device({ fetch });
  mac.save(photographed);
  mac.event("deactivated");
  await tick();
  iphone.event("activated");
  await tick();

  assert.deepEqual(requests.map((request) => request.method), ["PUT", "GET"]);
  assert.equal(requests[1].cache, "no-store");
  assert.deepEqual(iphone.state(), photographed);
  assert.equal(iphone.reloads(), 1);
  assert.deepEqual(iphone.metadata(), { user, updated_at: newRevision, dirty: false });
});

test("the app recovers when the initial loader has not received the cloud state", async () => {
  const iphone = device({
    ready: "pending",
    fetch: async () => response({ state: photographed, updated_at: newRevision }),
  });
  await tick();

  assert.deepEqual(iphone.state(), photographed);
  assert.equal(iphone.ready(), "ok");
  assert.equal(iphone.reloads(), 1);
});

test("a remote update waits until the open editor is closed", async () => {
  const requests = [];
  const iphone = device({
    fetch: async (url, options) => {
      requests.push(options.method);
      return response({ state: photographed, updated_at: newRevision });
    },
  });
  iphone.editor(true);
  iphone.event("visibilitychange");
  await tick();
  iphone.event("activated");
  await tick();
  assert.deepEqual(requests, ["GET"]);
  assert.deepEqual(iphone.state(), initial);
  assert.equal(iphone.reloads(), 0);

  iphone.editor(false);
  await tick();
  assert.deepEqual(requests, ["GET", "GET"]);
  assert.deepEqual(iphone.state(), photographed);
  assert.equal(iphone.reloads(), 1);
});

test("returning while a save is in flight waits for the save and keeps the current screen", async () => {
  const requests = [];
  let finishSave;
  const mac = device({
    fetch: (url, options) => {
      requests.push(options.method);
      if (options.method === "PUT") return new Promise((resolve) => { finishSave = resolve; });
      return Promise.resolve(response({ state: photographed, updated_at: newRevision }));
    },
  });
  mac.save(photographed);
  mac.event("deactivated");
  mac.event("activated");
  assert.deepEqual(requests, ["PUT"]);

  finishSave(response({ updated_at: newRevision }));
  await tick();
  assert.deepEqual(requests, ["PUT", "GET"]);
  assert.deepEqual(mac.state(), photographed);
  assert.equal(mac.reloads(), 0);
});

test("opening the website outside Telegram keeps the photo on that device", () => {
  const browser = device({ initData: "", fetch() { assert.fail("unexpected request"); } });
  browser.save(photographed);
  browser.event("activated");
  browser.event("visibilitychange");
  assert.deepEqual(browser.state(), photographed);
  assert.deepEqual(browser.metadata(), { user, updated_at: oldRevision, dirty: false });
});
