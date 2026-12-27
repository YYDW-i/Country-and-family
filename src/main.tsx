import { createRoot } from "react-dom/client";
import "./ui/styles.css";
import { LoginScreen } from "./ui/LoginScreen";
import { createAccountClient } from "../electron/cloud.mjs";
import { currentPlayer, openPlayer } from "./persistence/player";

const root = createRoot(document.getElementById("root")!);
const account =
  location.protocol === "shanhe:"
    ? window.shanheDesktop!.account
    : createAccountClient();

window.shanheDesktop?.beforeClose(async () => {
  const player = currentPlayer();
  if (!player) return true;
  return (await player.flush()) || !player.getSnapshot().localError;
});
root.render(
  <LoginScreen
    account={account}
    enter={async (data) => {
      await openPlayer(data, account);
      const { startGame } = await import("./game");
      root.render(startGame());
    }}
  />,
);
