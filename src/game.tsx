import { App } from "./ui/GameFrame";
import "./ui/warDesk.css";
import "./ui/innerPages.css";
import "./ui/cinnabar.css";
import { restoreMusic } from "./ui/music";

export function startGame() {
  restoreMusic();
  return <App />;
}
