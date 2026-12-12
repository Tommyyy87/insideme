import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const games = JSON.parse(readFileSync(new URL("../data/games.json", import.meta.url), "utf8"));

test("games.json enthält genau die zwei Spiele", () => {
  assert.deepEqual(games.map((g) => g.id).sort(), ["ich-hab-noch-nie", "wahrheit-oder-pflicht"]);
});

test("titel, modul und karten sind relative Pfade bzw. Titel", () => {
  for (const g of games) {
    assert.ok(g.titel && typeof g.titel === "string");
    assert.ok(g.modul.startsWith("./"), `${g.id}: modul`);
    assert.ok(g.karten.startsWith("./"), `${g.id}: karten`);
  }
});
