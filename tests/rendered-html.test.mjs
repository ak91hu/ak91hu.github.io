import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("production build contains the dashboard shell and social preview", async () => {
  const [html, css, script] = await Promise.all([
    readFile(new URL("dist/client/index.html", root), "utf8"),
    readFile(new URL("dist/client/assets/" + (await findAsset(".css")), root), "utf8"),
    readFile(new URL("dist/client/assets/" + (await findAsset(".js")), root), "utf8"),
  ]);

  assert.match(html, /<title>Ákos \/ Movement Log<\/title>/);
  assert.match(html, /<div id="root"><\/div>/);
  assert.match(html, /og\.png/);
  assert.match(css, /--lime:\s*#b7ff3c/);
  assert.match(script, /23,956/);
  assert.match(script, /Download PNG/);
});

test("analysis output is internally consistent and privacy-safe", async () => {
  const data = JSON.parse(await readFile(new URL("app/activity-data.json", root), "utf8"));

  assert.equal(data.totals.activities, 929);
  assert.equal(data.totals.distance_km, 23956.3);
  assert.equal(data.coverage.first_activity, "2022-03-19");
  assert.equal(data.coverage.last_activity, "2026-08-02");
  assert.ok(data.weather.run_buckets.length >= 4);

  const serialized = JSON.stringify(data).toLowerCase();
  assert.doesNotMatch(serialized, /@/);
  assert.doesNotMatch(serialized, /latitude|longitude|polyline|start_latlng/);
});

test("worker serves assets and falls back to the SPA shell", async () => {
  const workerUrl = new URL("dist/server/index.js", root);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  const requested = [];
  const env = {
    ASSETS: {
      async fetch(request) {
        const path = new URL(request.url).pathname;
        requested.push(path);
        if (path === "/index.html") {
          return new Response("<!doctype html><div id=\"root\"></div>", {
            headers: { "content-type": "text/html" },
          });
        }
        return new Response("Not found", { status: 404 });
      },
    },
  };

  const response = await worker.fetch(new Request("https://example.test/performance"), env);
  assert.equal(response.status, 200);
  assert.deepEqual(requested, ["/performance", "/index.html"]);
});

async function findAsset(suffix) {
  const { readdir } = await import("node:fs/promises");
  const assets = await readdir(new URL("dist/client/assets/", root));
  const match = assets.find((entry) => entry.endsWith(suffix));
  assert.ok(match, `expected a built ${suffix} asset`);
  return match;
}
