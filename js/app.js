import { mountRouter, go } from "./ui/router.js";
import { applyTheme, setMotion } from "./ui/theme.js";
import { DEFAULT_THEME_ID } from "./core/themes.js";
import { isAgeOk } from "./ui/screens/age-gate.js";
import "./ui/screens/home.js";

function readSetting(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

applyTheme(readSetting("insideme.theme", DEFAULT_THEME_ID).replace(/^"|"$/g, ""));
setMotion(true);
mountRouter(document.getElementById("app"));
go(isAgeOk() ? "home" : "age-gate");
