import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from "crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";

export const MAX_UPLOAD = 3 * 1024 * 1024;
export const STATUS_LABEL = { DRAFT: "下書き", SENT: "署名待ち", SIGNED: "締結済み", MANUAL: "手動登録", CANCELED: "取り消し" } as const;

// 取引先が署名済みで、自社の承認を待っている状態は「SENT かつ signedAt あり」
export const statusOf = (c: { status: keyof typeof STATUS_LABEL; signedAt: Date | null; ownSealPng?: Uint8Array | null }) =>
  c.status === "SENT" && c.signedAt ? "承認待ち" : c.status === "SENT" && c.ownSealPng === null ? "捺印待ち" : STATUS_LABEL[c.status];
export const sha256 = (data: Uint8Array | string) => createHash("sha256").update(data).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}
export function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(Buffer.from(hash, "hex"), scryptSync(password, salt, 32));
}

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(secret);
}
async function setCookie(name: string, payload: Record<string, string>, seconds: number) {
  const token = await new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setExpirationTime(Math.floor(Date.now() / 1000) + seconds).sign(key());
  (await cookies()).set(name, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: seconds, path: "/" });
}
async function readCookie(name: string) {
  const token = (await cookies()).get(name)?.value;
  if (!token) return null;
  try {
    return (await jwtVerify(token, key())).payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

export const setCompanySession = (companyId: string) => setCookie("esign_company", { companyId }, 60 * 60 * 8);
export const clearCompanySession = async () => (await cookies()).delete("esign_company");
export async function requireCompany() {
  const id = (await readCookie("esign_company"))?.companyId;
  const company = typeof id === "string" ? await prisma.contractCompany.findUnique({ where: { id }, select: { id: true, name: true, sealPng: true } }) : null;
  if (!company) redirect("/contracts/login");
  return company;
}

// 取引先側: 確認コードを通ったブラウザだけが、その契約1件を開ける
const signerCookie = (contractId: string) => `esign_signer_${contractId}`;
export const setSignerSession = (contractId: string) => setCookie(signerCookie(contractId), { contractId }, 60 * 60);
export const isSigner = async (contractId: string) => (await readCookie(signerCookie(contractId)))?.contractId === contractId;

export async function logEvent(contractId: string, action: string, detail?: string) {
  const h = await headers();
  await prisma.contractEvent.create({
    data: { contractId, action, detail, ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null, userAgent: h.get("user-agent")?.slice(0, 300) ?? null },
  });
}

// 画面から届く印影・署名(PNGのdata URL)だけを受け付ける
export function pngFromDataUrl(value: FormDataEntryValue | null): Uint8Array<ArrayBuffer> | null {
  const s = String(value ?? "");
  if (!s.startsWith("data:image/png;base64,")) return null;
  const buf = Buffer.from(s.slice(22), "base64");
  if (buf.length < 100 || buf.length > 700_000 || buf.subarray(1, 4).toString() !== "PNG") return null;
  return new Uint8Array(buf);
}
