import { test } from "node:test";
import assert from "node:assert/strict";
import { splitByStore } from "@/lib/store-sections";
import type { StatementStaff, StatementExtra } from "@/lib/invoice-draft";

const staff = (place: string, dates: string[], rate: number): StatementStaff => ({
  name: "伊藤　拓也",
  places: [place],
  carriers: ["au"],
  dates,
  dayPlaces: Object.fromEntries(dates.map((d) => [d, place])),
  days: dates.length,
  serviceExTax: rate * dates.length,
  serviceCalc: `日額 ¥${rate.toLocaleString("ja-JP")} × ${dates.length}日`,
  dailyRateExTax: rate,
  travel: { mode: "NONE", amountExTax: 0, amountInclTax: 0 },
});

test("店舗別の内訳書: 店舗に属さない項目(新幹線代・区分=共通・交通費)は、区分と種類をそのまま残す", () => {
  const shinkansen: StatementExtra = { label: "新幹線代（東京⇔仙台）", amountExTax: 52730, amountInclTax: 58003, calc: "10,546円 × 5回（2.5往復）＝ 52,730円", section: "共通", category: "TRAVEL" };
  const r = splitByStore([staff("auショップ築館店", ["2026-12-03"], 30000), staff("auショップ古川大宮店", ["2026-12-05", "2026-12-06"], 25000)], [shinkansen]);
  assert.deepEqual(r.staff.map((s) => [s.section, s.serviceExTax, s.serviceCalc]), [
    ["auショップ築館店", 30000, "日額 ¥30,000 × 1日"],
    ["auショップ古川大宮店", 50000, "日額 ¥25,000 × 2日"],
  ]);
  assert.equal(r.extras[0].section, "共通");
  assert.equal(r.extras[0].category, "TRAVEL");
  assert.deepEqual(r.warnings, []);
});
