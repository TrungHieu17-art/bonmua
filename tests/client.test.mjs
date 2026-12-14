import test from "node:test";
import assert from "node:assert/strict";

function createStorageMock(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

async function loadClient({ apiBase = "http://localhost:8080/api/v1", initialStorage = {}, fetchImpl } = {}) {
  process.env.VITE_API_BASE = apiBase;
  globalThis.localStorage = createStorageMock(initialStorage);
  globalThis.fetch = fetchImpl;
  const tag = `${Date.now()}-${Math.random()}`;
  return import(`../src/api/client.js?case=${tag}`);
}

test("api() sends JSON body, Bearer token, and returns response data", async () => {
  const calls = [];
  const client = await loadClient({
    apiBase: "https://api.example.com/api/v1/",
    initialStorage: {
      tthu3d_session: JSON.stringify({ token: "jwt-123", username: "tester", role: "USER" }),
    },
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ success: true, message: "ok", data: { id: "abc" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  const result = await client.api("/letters", { method: "POST", body: { content: "Xin chao" } });
  assert.deepEqual(result, { id: "abc" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.example.com/api/v1/letters");
  assert.equal(calls[0].init.headers["Content-Type"], "application/json");
  assert.equal(calls[0].init.headers.Authorization, "Bearer jwt-123");
  assert.equal(calls[0].init.headers["ngrok-skip-browser-warning"], undefined);
});

test("api() and fetchSpeech() include ngrok-skip-browser-warning header for ngrok URLs", async () => {
  const calls = [];
  const client = await loadClient({
    apiBase: "https://demo-tunnel.ngrok-free.app/api/v1",
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      if (url.endsWith("/companion/speak")) {
        return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      }
      return new Response(JSON.stringify({ success: true, data: { mood: [] } }), { status: 200 });
    },
  });

  await client.fetchOptions();
  const audio = await client.fetchSpeech("Giáng sinh vui vẻ");
  assert.ok(audio instanceof Blob);
  assert.equal(calls[0].init.headers["ngrok-skip-browser-warning"], "true");
  assert.equal(calls[1].init.headers["ngrok-skip-browser-warning"], "true");
});

test("api() clears session on 401 and throws ApiError with server message", async () => {
  const client = await loadClient({
    initialStorage: {
      tthu3d_session: JSON.stringify({ token: "expired-jwt", username: "tester", role: "USER" }),
    },
    fetchImpl: async () =>
      new Response(JSON.stringify({ success: false, message: "Phiên đăng nhập hết hạn" }), { status: 401 }),
  });

  assert.ok(client.getSession());
  await assert.rejects(
    () => client.api("/letters/mine"),
    (err) => err instanceof client.ApiError && err.status === 401 && err.message === "Phiên đăng nhập hết hạn",
  );
  assert.equal(client.getSession(), null);
  assert.equal(globalThis.localStorage.getItem("tthu3d_session"), null);
});

test("api() wraps network failure into ApiError(0)", async () => {
  const client = await loadClient({
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });

  await assert.rejects(
    () => client.api("/health"),
    (err) => err instanceof client.ApiError && err.status === 0,
  );
});

test("drawSkyLetter() batches requests and returns null on failure", async () => {
  let hits = 0;
  const client = await loadClient({
    fetchImpl: async () => {
      hits++;
      if (hits === 1) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              { id: "1", content: "Chuc 1" },
              { id: "2", content: "Chuc 2" },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response("down", { status: 503 });
    },
  });

  const first = await client.drawSkyLetter();
  const second = await client.drawSkyLetter();
  const third = await client.drawSkyLetter();
  assert.equal(first.id, "1");
  assert.equal(second.id, "2");
  assert.equal(third, null);
  assert.equal(hits, 2);
});

test("fetchSpeech() stops calling backend after 503", async () => {
  let hits = 0;
  const client = await loadClient({
    fetchImpl: async () => {
      hits++;
      return new Response("disabled", { status: 503 });
    },
  });

  assert.equal(await client.fetchSpeech("Hello"), null);
  assert.equal(await client.fetchSpeech("Hello again"), null);
  assert.equal(hits, 1);
});
