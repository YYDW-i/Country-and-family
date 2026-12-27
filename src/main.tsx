import { createRoot } from "react-dom/client";
import "./ui/styles.css";
import { LoginScreen } from "./ui/LoginScreen";
import { createLogin } from "../electron/access.mjs";
import { publicKey } from "../electron/issuer.json";

const root = createRoot(document.getElementById("root")!);
const login =
  location.protocol === "shanhe:"
    ? window.shanheDesktop!.login
    : createLogin(publicKey, fetch, (revision) => {
        const key = "shanhe-registry-revision";
        if (Number(localStorage.getItem(key)) > revision) return false;
        localStorage.setItem(key, String(revision));
        return true;
      });

root.render(
  <LoginScreen
    login={login}
    enter={async () => {
      const { startGame } = await import("./game");
      root.render(startGame());
    }}
  />,
);
