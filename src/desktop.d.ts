import type { Account } from "../electron/cloud.mjs";
declare global {
  interface Window {
    shanheDesktop?: {
      account: Account;
      beforeClose: (flush: () => Promise<boolean>) => void;
      exportSave: (data: string) => Promise<boolean>;
      importSave: () => Promise<string | null>;
    };
  }
}
