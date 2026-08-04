import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const clientDirectory = resolve("dist", "client");
const htmlPath = resolve(clientDirectory, "index.html");
let html = await readFile(htmlPath, "utf8");

const scriptTag = html.match(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/i);
const styleTag = html.match(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/i);

if (!scriptTag || !styleTag) {
  throw new Error("Could not find the built script and stylesheet to inline.");
}

const localPath = (reference) => resolve(clientDirectory, reference.replace(/^\.\//, "").replace(/^\//, ""));
const [javascript, css] = await Promise.all([
  readFile(localPath(scriptTag[1]), "utf8"),
  readFile(localPath(styleTag[1]), "utf8"),
]);

if (/(^|[;}])\s*export\s|\bimport\.meta\b/.test(javascript)) {
  throw new Error("The production bundle still requires module loading and cannot be made portable.");
}

const inlineScript = `<script>\n${javascript.replaceAll("</script", "<\\/script")}\n</script>`;
html = html
  .replace(styleTag[0], () => `<style>\n${css}\n</style>`)
  .replace(scriptTag[0], "")
  .replace("</body>", () => `  ${inlineScript}\n  </body>`);

await writeFile(htmlPath, html, "utf8");
await writeFile(resolve(clientDirectory, ".nojekyll"), "", "utf8");
console.log(`Portable dashboard written to ${htmlPath}`);
