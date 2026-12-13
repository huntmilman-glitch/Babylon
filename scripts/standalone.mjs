import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { Script } from "node:vm";

const root = new URL("../", import.meta.url);
export const output = new URL("Babylon-Gallery-final-corrected.html", root);
const read = (path) =>
  readFileSync(new URL(path, root), "utf8").replace(/\r\n?/g, "\n");

function hash(text) {
  return "'sha256-" + createHash("sha256").update(text).digest("base64") + "'";
}

export function standalone() {
  // The gallery uses only named imports and top-level function/const exports.
  // Emit each dependency once before its consumers. Fail on unsupported syntax.
  const seen = new Set();
  const sources = [];
  function visit(name) {
    if (seen.has(name)) return;
    seen.add(name);
    const source = read("js/" + name)
      .replace(
        /^import \{[\w,\s]+\} from "\.\/([\w-]+\.js)";$/gm,
        (_, dependency) => {
          visit(dependency);
          return "";
        },
      )
      .replace(/^export (?=(?:async )?function |const )/gm, "");
    sources.push(source.trim());
  }
  visit("app.js");
  const script =
    '\n"use strict";\n(() => {\n' + sources.join("\n\n") + "\n})();\n";
  new Script(script);
  const style = "\n" + read("css/gallery.css");
  const icon = Buffer.from(read("assets/favicon.svg")).toString("base64");
  let html = read("index.html");
  html = html.replace(
    "<!doctype html>",
    () => "<!doctype html>\n<!--\n" + read("LICENSE") + "-->",
  );
  function replace(marker, value) {
    if (html.split(marker).length !== 2)
      throw new Error("Expected one " + marker);
    html = html.replace(marker, () => value);
  }
  replace("./assets/favicon.svg", "data:image/svg+xml;base64," + icon);
  replace(
    '<link rel="stylesheet" href="./css/gallery.css" />',
    "<style>" + style + "</style>",
  );
  replace(
    '<script type="module" src="./js/app.js"></script>',
    "<script>" + script + "</script>",
  );
  replace("script-src 'self'", "script-src " + hash(script));
  replace("style-src 'self'", "style-src " + hash(style));
  return html;
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(output, standalone());
}
