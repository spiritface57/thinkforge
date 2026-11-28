import { createRoot } from "react-dom/client";
import { boot } from "./actions";
import { startActivityTimer } from "./activity";
import { App } from "./App";
import "./styles.css";

createRoot(document.getElementById("app")!).render(<App />);
startActivityTimer();
void boot();
