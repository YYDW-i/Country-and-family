export type LoginResult =
  "ok" | "invalid" | "slow" | "limited" | "offline" | "untrusted";
export type Login = (name: string, secret: string) => Promise<LoginResult>;
export function createLogin(
  publicKey: string,
  request: typeof fetch,
  revisions: (revision: number) => boolean | Promise<boolean>,
): Login;
export function accountName(input: unknown): string;
export function grantFor(name: string, secret: string): Promise<string | null>;
export function verifyRegistry(
  text: string,
  publicKey: string,
): Promise<{ revision: number; grants: string[] }>;
export const endpoint: string;
export const limit: number;
