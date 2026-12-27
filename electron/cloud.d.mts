export interface Player {
  id: string;
  name: string;
  nickname: string;
  avatar: string;
}
export interface Snapshot {
  revision: number;
  saves: string;
}
export type SignIn = Snapshot & { player: Player };
export type Reply<T> = ({ error?: never } & T) | { error: string };
interface Actions {
  login: [{ name: string; password: string }, SignIn];
  register: [{ name: string; password: string }, SignIn];
  profile: [Pick<Player, "nickname" | "avatar">, { player: Player }];
  password: [{ current: string; password: string }, { ok: true }];
  sync: [Snapshot, { revision: number }];
  pull: [undefined, Snapshot];
  logout: [undefined, { ok: true }];
}
export type Account = <K extends keyof Actions>(
  action: K,
  fields: Actions[K][0],
) => Promise<Reply<Actions[K][1]>>;
export function createAccountClient(request?: typeof fetch): Account;
export const endpoint: string;
export const maxSave: number;
export function validAvatar(value: string): boolean;
export function validNickname(value: string): boolean;
export function validPassword(value: string): boolean;
export function normalizeName(value: string): string;
