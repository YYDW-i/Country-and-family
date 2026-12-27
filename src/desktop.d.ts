import type { Login } from "../electron/access.mjs";
declare global {
  interface Window {
    shanheDesktop?: {
      login: Login;
      exportSave: (data: string) => Promise<boolean>;
      importSave: () => Promise<string | null>;
    };
  }
}
