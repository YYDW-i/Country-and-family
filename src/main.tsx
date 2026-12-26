import { createRoot } from "react-dom/client";
import { App } from "./ui/GameFrame";
import "./ui/styles.css";
import "./ui/warDesk.css";
import "./ui/innerPages.css";
import { restoreMusic } from "./ui/music";
restoreMusic();
createRoot(document.getElementById("root")!).render(<App />);
