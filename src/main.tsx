import { createRoot } from "react-dom/client";
import { App } from "./ui/GameFrame";
import "./ui/styles.css";
import "./ui/warDesk.css";
createRoot(document.getElementById("root")!).render(<App />);
