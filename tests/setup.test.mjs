import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeEinstellungen, DEFAULT_EINSTELLUNGEN } from "../js/ui/screens/setup.js";

test("gespeicherte Stufe 4 ohne Freischaltung wird auf 3 begrenzt", () => {
  assert.equal(mergeEinstellungen({ stufe: 4 }, false).stufe, 3);
  assert.equal(mergeEinstellungen({ stufe: 4 }, true).stufe, 4);
  assert.equal(mergeEinstellungen({ nurPartnerAbStufe: 4 }, false).nurPartnerAbStufe, null);
});

test("kaputte gespeicherte Werte fallen auf Standard zurück", () => {
  for (const kaputt of [null, "x", 5, [], { stufe: "zwei", jokerProPerson: -1, tempo: "rasant", ziel: 5, autoSteigen: "ja" }]) {
    assert.deepEqual(mergeEinstellungen(kaputt, false), DEFAULT_EINSTELLUNGEN);
  }
});

test("kartenModus: Standard „gemischt“, gültige Werte bleiben, Unsinn fällt zurück", () => {
  assert.equal(DEFAULT_EINSTELLUNGEN.kartenModus, "gemischt");
  for (const m of ["gemischt", "eigene", "mitgeliefert"]) assert.equal(mergeEinstellungen({ kartenModus: m }, false).kartenModus, m);
  assert.equal(mergeEinstellungen({ kartenModus: "alle" }, false).kartenModus, "gemischt");
});

test("gültige Werte bleiben erhalten", () => {
  const e = mergeEinstellungen({ stufe: 3, jokerProPerson: 0, tempo: "schnell", nurPartnerAbStufe: 2, belohnung: "Kino" }, false);
  assert.equal(e.stufe, 3);
  assert.equal(e.jokerProPerson, 0);
  assert.equal(e.tempo, "schnell");
  assert.equal(e.nurPartnerAbStufe, 2);
  assert.equal(e.belohnung, "Kino");
});
