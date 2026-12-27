import { createRoot } from "react-dom/client";
import "../../src/ui/styles.css";
import "../../src/ui/titleScreen.css";
import { startGame } from "../../src/game";

createRoot(document.getElementById("root")!).render(startGame());
