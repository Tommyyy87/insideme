import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { VERSION } from "../js/version.js";

const root = new URL("..", import.meta.url).pathname;
const swText = readFileSync(join(root, "sw.js"), "utf8");

function dateien() {
  const m = swText.match(/const DATEIEN = (\[[\s\S]*?\]);/);
  assert.ok(m, "DATEIEN in sw.js nicht gefunden");
  return JSON.parse(m[1]);
}

function alleDateien(ordner) {
  const out = [];
  for (const name of readdirSync(join(root, ordner))) {
    const rel = `${ordner}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) out.push(...alleDateien(rel));
    else out.push(rel);
  }
  return out;
}

const norm = (p) => p.replace(/^\.\//, "");

test("sw.js: jede Datei in DATEIEN existiert", () => {
  const liste = dateien();
  assert.ok(liste.length > 10);
  for (const p of liste) {
    if (p === "./") continue;
    assert.ok(existsSync(join(root, norm(p))), `fehlt im Repo: ${p}`);
  }
  assert.equal(new Set(liste).size, liste.length, "Einträge doppelt");
});

test("sw.js: jede Datei unter js/, css/, data/, icons/ ist in DATEIEN", () => {
  const liste = new Set(dateien().map(norm));
  for (const ordner of ["js", "css", "data", "icons"]) {
    for (const p of alleDateien(ordner)) assert.ok(liste.has(p), `nicht in DATEIEN: ${p}`);
  }
});

test("sw.js: index.html, Startadresse und Manifest sind in DATEIEN", () => {
  const liste = dateien();
  assert.ok(liste.includes("./") || liste.includes("."), "Startadresse ./ fehlt");
  for (const p of ["index.html", "manifest.webmanifest"]) assert.ok(liste.map(norm).includes(p), `${p} fehlt`);
});

test("sw.js und js/version.js haben dieselbe VERSION", () => {
  const m = swText.match(/const VERSION = "([^"]+)";/);
  assert.ok(m, "VERSION in sw.js nicht gefunden");
  assert.equal(m[1], VERSION);
});

test("manifest.webmanifest: Name, Anzeige, Pfade, Icons", () => {
  const mf = JSON.parse(readFileSync(join(root, "manifest.webmanifest"), "utf8"));
  assert.equal(mf.name, "Spieleabend");
  assert.equal(mf.short_name, "Spieleabend");
  assert.equal(mf.display, "standalone");
  assert.equal(mf.start_url, "./");
  assert.equal(mf.scope, "./");
  assert.equal(mf.background_color, "#0E1A3A");
  assert.equal(mf.theme_color, "#0E1A3A");
  const groessen = mf.icons.map((i) => i.sizes).sort();
  assert.deepEqual(groessen, ["180x180", "192x192", "512x512"]);
  for (const i of mf.icons) assert.ok(existsSync(join(root, norm(i.src))), `Icon fehlt: ${i.src}`);
  assert.equal(mf.icons.find((i) => i.sizes === "512x512").purpose, "any maskable");
});
