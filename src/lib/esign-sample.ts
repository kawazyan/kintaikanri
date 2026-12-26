import { prisma } from "@/lib/prisma";
import { isDemoMode } from "@/lib/demo";
import { sha256 } from "@/lib/esign";
import { appendRecord, stamp } from "@/lib/esign-pdf";
import { renderTemplate } from "@/lib/esign-template-pdf";
import { findTemplate } from "@/lib/esign-templates";
import { SAMPLE_SEAL, SAMPLE_SIGN } from "@/lib/esign-sample-images";

// 取引先は、勤怠システムに入っているダミーの取引先(Client)を使う。なければ下の名前。
const FALLBACK = [
  { name: "株式会社サンプル商事", invoiceEmails: "keiri-a@example.invalid" },
  { name: "株式会社テスト電機", invoiceEmails: "keiri-b@example.invalid" },
];
const SAMPLES = [
  { start: "2026-10-01", signed: "2026-09-25T10:00:00+09:00", work: "携帯電話販売の店頭における販売支援業務", fee: "月額300,000円(税別)" },
  { start: "2026-12-01", signed: "2026-11-20T15:30:00+09:00", work: "イベントの企画及び当日の運営業務", fee: "1回100,000円(税別)" },
];

// お試し用: 締結済みのダミー契約を入れる(デモ環境だけ。同じ取引先があれば何もしない)
export async function seedSamples(companyId: string, companyName: string) {
  if (!isDemoMode()) return;
  const t = findTemplate("outsourcing")!;
  const seal = new Uint8Array(Buffer.from(SAMPLE_SEAL, "base64"));
  const sign = new Uint8Array(Buffer.from(SAMPLE_SIGN, "base64"));
  const clients = await prisma.client.findMany({ orderBy: { name: "asc" }, take: SAMPLES.length, select: { name: true, invoiceEmails: true } });
  for (const [i, client] of (clients.length ? clients : FALLBACK).entries()) {
    const d = { ...SAMPLES[i], partner: client.name, email: client.invoiceEmails?.split(",")[0].trim() || "sample@example.invalid" };
    if (await prisma.contractPartner.findUnique({ where: { companyId_name: { companyId, name: d.partner } } })) continue;
    const { pdf, fields } = await renderTemplate(t, { work: d.work, fee: d.fee, close: "末日", payMonth: "翌月", payDay: "末日", start: d.start, court: "仙台地方裁判所" }, companyName, d.partner);
    const stamped = await stamp(pdf, fields, { ownSeal: seal, partnerSign: sign, partnerSeal: seal });
    const signedPdf = await appendRecord(stamped, [["注意", "これは画面確認用のダミーの契約書です。実際には締結していません。"], ["契約書", t.title], ["甲", companyName], ["乙", d.partner]]);
    const partner = await prisma.contractPartner.create({ data: { companyId, name: d.partner, email: d.email } });
    await prisma.contract.create({
      data: {
        companyId, partnerId: partner.id, title: t.title, status: "SIGNED", originalPdf: pdf, originalHash: sha256(pdf), signedPdf, fields,
        sentAt: new Date(d.signed), signedAt: new Date(d.signed), signerName: "見本 太郎",
        events: { create: { action: "ダミーデータとして登録" } },
      },
    });
  }
}
