import { SignJWT, jwtVerify } from "jose";

/** 取引先に渡す訓練シミュレーター用リンクの有効時間(秒)。3時間 */
export const TRAINING_LINK_TTL_SECONDS = 60 * 60 * 3;

const KIND = "au-training";

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(secret);
}

/** 発行から3時間だけ有効な署名つきトークンを作る(DBには保存しない) */
export async function createTrainingToken(ttlSeconds = TRAINING_LINK_TTL_SECONDS) {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ttlSeconds;
  const token = await new SignJWT({ k: KIND }).setProtectedHeader({ alg: "HS256" }).setIssuedAt(now).setExpirationTime(exp).sign(key());
  return { token, exp };
}

export type TrainingTokenState = "ok" | "expired" | "invalid";

export async function checkTrainingToken(token: string | undefined): Promise<{ state: TrainingTokenState; exp?: number }> {
  if (!token) return { state: "invalid" };
  try {
    const { payload } = await jwtVerify(token, key());
    if (payload.k !== KIND) return { state: "invalid" };
    return { state: "ok", exp: payload.exp };
  } catch (e) {
    const code = (e as { code?: string } | null)?.code;
    return { state: code === "ERR_JWT_EXPIRED" ? "expired" : "invalid" };
  }
}
