import { createRoot } from "react-dom/client";
import { boot } from "./actions";
import { startActivityTimer } from "./activity";
import { App } from "./App";
import "./styles.css";
import { render } from "./store";
import { applyTheme, watchSystemTheme } from "./theme";

applyTheme();
watchSystemTheme(render);

createRoot(document.getElementById("app")!).render(<App />);
startActivityTimer();
void boot();
