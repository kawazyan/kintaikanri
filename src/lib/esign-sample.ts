import { prisma } from "@/lib/prisma";
import { isDemoMode } from "@/lib/demo";
import { sha256 } from "@/lib/esign";
import { appendRecord, stamp } from "@/lib/esign-pdf";
import { renderTemplate } from "@/lib/esign-template-pdf";
import { findTemplate } from "@/lib/esign-templates";
import { SAMPLE_SEAL, SAMPLE_SIGN } from "@/lib/esign-sample-images";

const SAMPLES = [
  { partner: "株式会社サンプル商事（ダミー）", email: "sample1@example.com", start: "2026-10-01", signed: "2026-09-25T10:00:00+09:00", work: "携帯電話販売の店頭における販売支援業務", fee: "月額300,000円(税別)" },
  { partner: "株式会社テスト企画（ダミー）", email: "sample2@example.com", start: "2026-12-01", signed: "2026-11-20T15:30:00+09:00", work: "イベントの企画及び当日の運営業務", fee: "1回100,000円(税別)" },
];

// お試し用: 締結済みのダミー契約を入れる(デモ環境だけ。同じ取引先があれば何もしない)
export async function seedSamples(companyId: string, companyName: string) {
  if (!isDemoMode()) return;
  const t = findTemplate("outsourcing")!;
  const seal = new Uint8Array(Buffer.from(SAMPLE_SEAL, "base64"));
  const sign = new Uint8Array(Buffer.from(SAMPLE_SIGN, "base64"));
  for (const d of SAMPLES) {
    if (await prisma.contractPartner.findUnique({ where: { companyId_name: { companyId, name: d.partner } } })) continue;
    const { pdf, fields } = await renderTemplate(t, { work: d.work, fee: d.fee, pay: "業務を行った月の翌月末日", start: d.start, court: "仙台地方裁判所" }, companyName, d.partner);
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
