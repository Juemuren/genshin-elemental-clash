import { createRoot } from "react-dom/client";
import { trackMatches } from "../application/saves";
import { App } from "./App";
import "./i18n/init";

const root = document.getElementById("root");
if (!root) throw new Error("Missing game root");
void trackMatches().then(() => createRoot(root).render(<App />));
