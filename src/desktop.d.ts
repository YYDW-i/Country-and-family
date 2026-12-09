export {};
declare global {
  interface Window {
    shanheDesktop?: {
      exportSave: (data: string) => Promise<boolean>;
      importSave: () => Promise<string | null>;
    };
  }
}
