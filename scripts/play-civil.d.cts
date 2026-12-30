import type { Page } from "@playwright/test";
declare function playCivil(
  page: Page,
  observe?: (stage: number | "triple") => Promise<void>,
): Promise<void>;
export = playCivil;
