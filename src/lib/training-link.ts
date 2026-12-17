import { SignJWT, jwtVerify } from "jose";

/** 取引先に渡す訓練シミュレーター用リンクを「開いてよい期間」(秒)。作ってから3時間 */
export const TRAINING_LINK_TTL_SECONDS = 60 * 60 * 3;
/** リンクを開いてから、シミュレーターを使える時間(秒)。3時間 */
export const TRAINING_SESSION_TTL_SECONDS = 60 * 60 * 3;
export const TRAINING_SESSION_COOKIE = "au_training_session";

const LINK = "au-training-link";
const SESSION = "au-training-session";

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(secret);
}

async function make(kind: string, ttlSeconds: number) {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ttlSeconds;
  const token = await new SignJWT({ k: kind }).setProtectedHeader({ alg: "HS256" }).setIssuedAt(now).setExpirationTime(exp).sign(key());
  return { token, exp };
}

/** 管理画面で作る専用リンク用(作ってから3時間だけ開ける)。DBには保存しない */
export const createTrainingToken = (ttl = TRAINING_LINK_TTL_SECONDS) => make(LINK, ttl);
/** リンクを開いた時点から3時間使えるようにする、ブラウザ側の利用券 */
export const createTrainingSession = (ttl = TRAINING_SESSION_TTL_SECONDS) => make(SESSION, ttl);

export type TrainingTokenState = "ok" | "expired" | "invalid";

async function check(kind: string, token: string | undefined): Promise<{ state: TrainingTokenState; exp?: number }> {
  if (!token) return { state: "invalid" };
  try {
    const { payload } = await jwtVerify(token, key());
    if (payload.k !== kind) return { state: "invalid" };
    return { state: "ok", exp: payload.exp };
  } catch (e) {
    const code = (e as { code?: string } | null)?.code;
    return { state: code === "ERR_JWT_EXPIRED" ? "expired" : "invalid" };
  }
}

export const checkTrainingToken = (t: string | undefined) => check(LINK, t);
export const checkTrainingSession = (t: string | undefined) => check(SESSION, t);
