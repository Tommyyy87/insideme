import { mountRouter, go } from "./ui/router.js";
import { applyTheme, setMotion } from "./ui/theme.js";
import { DEFAULT_THEME_ID } from "./core/themes.js";
import { isAgeOk } from "./ui/screens/age-gate.js";
import { store } from "./ui/store.js";
import "./ui/screens/home.js";
import "./ui/screens/players.js";
import "./ui/screens/setup.js";
import "./ui/screens/play.js";
import "./ui/screens/play-ihnn.js";
import "./ui/screens/standings.js";
import "./ui/screens/awards.js";
import "./ui/screens/custom-cards.js";
import "./ui/screens/saves.js";

applyTheme(store.get("theme", DEFAULT_THEME_ID));
setMotion(true);
mountRouter(document.getElementById("app"));
go(isAgeOk() ? "home" : "age-gate");
