import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("production dashboard is self-contained for direct file opening", async () => {
  const html = await readFile(new URL("dist/client/index.html", root), "utf8");

  assert.match(html, /<title>Ákos \/ Movement Log<\/title>/);
  assert.match(html, /<div id="root"><\/div>/);
  assert.match(html, /og\.png/);
  assert.match(html, /--lime:\s*#78a79a/);
  assert.match(html, /23,956/);
  assert.match(html, /Download PNG/);
  assert.match(html, /<style>/);
  assert.match(html, /<script>\s*var /);
  assert.ok(
    html.indexOf('<div id="root"></div>') < html.indexOf("<script>"),
    "the app script must execute after its root element exists",
  );
  const inlineScript = html.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(inlineScript, "expected the portable app script at the end of body");
  assert.doesNotThrow(() => new Function(inlineScript[1]));
  assert.doesNotMatch(html.slice(0, html.indexOf("<script>")), /type="module"|<link[^>]+rel="stylesheet"/);
  assert.doesNotMatch(html, /(?:src|href)="\.\/assets\//);
  await access(new URL("dist/client/.nojekyll", root));
});

test("analysis output is internally consistent and privacy-safe", async () => {
  const data = JSON.parse(await readFile(new URL("app/activity-data.json", root), "utf8"));
  const routes = JSON.parse(await readFile(new URL("app/route-data.json", root), "utf8"));

  assert.equal(data.totals.activities, 929);
  assert.equal(data.totals.distance_km, 23956.3);
  assert.equal(data.coverage.first_activity, "2022-03-19");
  assert.equal(data.coverage.last_activity, "2026-08-02");
  assert.ok(data.weather.run_buckets.length >= 4);
  assert.equal(data.half_marathons.count, 7);
  assert.equal(data.half_marathons.saturday_streak, 5);
  assert.equal(data.half_marathons.events.length, 7);
  assert.ok(data.half_marathons.events.every((activity) => activity.distance_km >= 21.0975));

  const serialized = JSON.stringify(data).toLowerCase();
  assert.doesNotMatch(serialized, /@/);
  assert.doesNotMatch(serialized, /latitude|longitude|polyline|start_latlng/);
  assert.equal(routes.half_marathons.length, 7);
  assert.ok(routes.coverage.routes_parsed >= 900);
  assert.ok(routes.favorite_routes.length >= 3);
  assert.ok(routes.half_marathons.every((activity) => activity.path.length > 20));
  assert.doesNotMatch(JSON.stringify(routes).toLowerCase(), /latitude|longitude|start_latlng/);
});

test("twenty detailed performance cards are ready for download", async () => {
  const directory = new URL("dist/client/cards/", root);
  const files = (await readdir(directory)).filter((file) => file.endsWith(".png")).sort();
  assert.equal(files.length, 20);

  for (const file of files) {
    const image = await readFile(new URL(file, directory));
    assert.deepEqual([...image.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(image.readUInt32BE(16), 1080);
    assert.equal(image.readUInt32BE(20), 1350);
  }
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
