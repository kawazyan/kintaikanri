import { test } from "node:test";
import assert from "node:assert/strict";
import { calcDevice, calcEstimate, calcUsage, newEstimateInput, splitPayments } from "./au-estimate-calc";
import { PLANS, discountsFor } from "./au-estimate-data";

const base = { storeDiscount: 0, pointDiscount: 0, program: "スマトク+" as const, count: 24, campaignIds: [], residual: null, needResidual: false };

test("スマトク+: iPhone 18 Pro 機種変更の4容量が公式の月額と一致する", () => {
  // 出典: au公式発表(iphone-mania 2026-09-12 掲載の表)。初回/2〜23回目/25ヵ月目に返却した場合の実質負担額
  const cases = [
    { price: 268800, first: 5854, rest: 5843, net: 134400 },
    { price: 315800, first: 6870, rest: 6865, net: 157900 },
    { price: 402800, first: 8768, rest: 8756, net: 201400 },
    { price: 519800, first: 11300, rest: 11300, net: 259900 },
  ];
  for (const c of cases) {
    const r = calcDevice({ ...base, price: c.price })!;
    assert.equal(r.firstPayment, c.first, `${c.price} 初回`);
    assert.equal(r.monthlyPayment, c.rest, `${c.price} 月々`);
    assert.equal(r.netBurden, c.net, `${c.price} 実質`);
    assert.equal(r.finalPayment, c.price / 2, `${c.price} 最終回`);
  }
});

test("写真の画面(18 Pro 256GB・マネ活2・通話定額ライト2・マネ活特典4件+スマートバリュー)と一致する", () => {
  const r = calcEstimate({
    ...newEstimateInput(),
    price: 268800,
    planId: "valuelink-moneykatsu2",
    callOption: "通話定額ライト2",
    discountIds: ["smart-value"],
    campaignIds: ["mane-tsushin", "mane-credit", "mane-kaimono", "mane-ginko"],
  });
  assert.equal(r.device!.storeNow, 0);
  assert.equal(r.device!.firstPayment, 5854);
  assert.equal(r.device!.monthlyPayment, 5843);
  assert.equal(r.device!.extMonthly, 5600); // 延長後月々
  assert.equal(r.usage.subtotal, 10208);
  assert.equal(r.usage.benefit, 6800);
  assert.equal(r.usage.net, 3408);
  assert.equal(r.monthlyTotal, 9251);
});

test("端数は初回に寄せる", () => {
  assert.deepEqual(splitPayments(100, 3), { first: 34, rest: 33 });
});

test("価格が未入力なら端末は計算しない", () => {
  assert.equal(calcDevice({ ...base, price: null }), null);
});

test("機種変更: Pro Max 4容量の最終回(50%を100円未満切り捨て)が公式と一致する", () => {
  // 出典: iphone-mania 2026-09-12 掲載のau公式価格(初回/2〜23回目)
  const cases = [
    { price: 295900, first: 6452, rest: 6434 },
    { price: 339900, first: 7398, rest: 7391 },
    { price: 427900, first: 9312, rest: 9304 },
    { price: 544900, first: 11866, rest: 11847 },
  ];
  for (const c of cases) {
    const r = calcDevice({ ...base, price: c.price })!;
    assert.equal(r.firstPayment, c.first, `${c.price} 初回`);
    assert.equal(r.monthlyPayment, c.rest, `${c.price} 月々`);
  }
});

test("MNP・新規・番号移行: 実質負担額から最終回を出すと公式の月額と一致する", () => {
  const cases = [
    { price: 268800, burden: 66900, first: 2924, rest: 2908 },
    { price: 315800, burden: 135900, first: 5924, rest: 5908 },
    { price: 402800, burden: 179400, first: 7800, rest: 7800 },
    { price: 519800, burden: 237900, first: 10354, rest: 10343 },
    { price: 295900, burden: 126000, first: 5484, rest: 5478 },
    { price: 339900, burden: 148000, first: 6452, rest: 6434 },
    { price: 427900, burden: 192000, first: 8366, rest: 8347 },
    { price: 544900, burden: 250500, first: 10898, rest: 10891 },
  ];
  for (const c of cases) {
    const r = calcDevice({ ...base, price: c.price, residual: c.price - c.burden, needResidual: true })!;
    assert.equal(r.firstPayment, c.first, `${c.price} 初回`);
    assert.equal(r.monthlyPayment, c.rest, `${c.price} 月々`);
    assert.equal(r.netBurden, c.burden, `${c.price} 実質`);
  }
  assert.equal(calcDevice({ ...base, price: 268800, needResidual: true }), null); // 残価が未確認なら出さない
});

test("公式PDF(2026年7月・10月時点)の機種別 最終回で、初回・月々が一致する", () => {
  // [機種代金, 新規系の最終回, 新規系 初回/月々, 機変の最終回, 機変 初回/月々]
  const rows: [number, number, number, number, number, number, number][] = [
    [127900, 83853, 1917, 1915, 60000, 2956, 2952], // 17e 256
    [169900, 109000, 2666, 2647, 90000, 3494, 3473], // 17e 512
    [168300, 134153, 1499, 1484, 83500, 3708, 3686], // 17 256
    [215800, 158000, 2514, 2513, 106500, 4756, 4752], // 17 512
    [232800, 142000, 3966, 3947, 120000, 4912, 4904], // 17 Pro 256
    [285800, 177500, 4724, 4708, 155500, 5670, 5665], // 17 Pro 512
    [329300, 203500, 5482, 5469, 181500, 6428, 6426], // 17 Pro 1TB
    [265800, 164500, 4412, 4404, 142500, 5380, 5360], // 17 Pro Max 256
    [309800, 191000, 5170, 5165, 169000, 6138, 6121], // 17 Pro Max 512
    [353800, 216500, 5982, 5969, 194500, 6928, 6926], // 17 Pro Max 1TB
    [429800, 257000, 7514, 7513, 235000, 8482, 8469], // 17 Pro Max 2TB
    [146000, 101953, 1917, 1915, 78100, 2956, 2952], // 16 128
    [419800, 189500, 10014, 10013, 167500, 10982, 10969], // Duo 256
    [459800, 204500, 11100, 11100, 182500, 12068, 12056], // Duo 512
    [534800, 234500, 13068, 13056, 212500, 14014, 14013], // Duo 1TB
  ];
  for (const [price, fn, nf, nr, fc, cf, cr] of rows) {
    const n = calcDevice({ ...base, price, residual: fn, needResidual: true })!;
    assert.equal(n.firstPayment, nf, `${price} 新規系 初回`);
    assert.equal(n.monthlyPayment, nr, `${price} 新規系 月々`);
    const c = calcDevice({ ...base, price, residual: fc, needResidual: true })!;
    assert.equal(c.firstPayment, cf, `${price} 機変 初回`);
    assert.equal(c.monthlyPayment, cr, `${price} 機変 月々`);
  }
});

test("割引: プラン別の金額(au・UQ公式)", async () => {
  const { PLANS, discountsFor } = await import("./au-estimate-data");
  const by = (name: string) => PLANS.find((p) => p.name === name);
  const amt = (name: string, id: string) => discountsFor(by(name)).find((d) => d.id === id)?.monthly;
  assert.equal(amt("auバリューリンクプラン", "family-2"), 660);
  assert.equal(amt("auバリューリンクプラン", "family-3"), 1210);
  assert.equal(amt("auバリューリンクプラン", "aupay-card"), 220);
  assert.equal(amt("使い放題MAX+ マネ活2", "family-3"), undefined);
  assert.equal(amt("U18バリュープラン(ギガ増量) 5G", "family-3"), 550);
  assert.equal(amt("U18バリュープラン(ギガ増量) 5G", "smart-value"), 550);
  assert.equal(amt("U12バリュープラン 5G", "u12-family"), 1100);
  assert.equal(amt("UQ mobile トクトクプラン2", "uq-home"), 1100);
  assert.equal(amt("UQ mobile トクトクプラン2", "uq-family"), 550);
  // コミコミプランバリュー: UQコミコミおトク割▲660 / UQ親子応援割▲1,100(自宅・家族セット割などは対象外)
  assert.equal(amt("UQ mobile コミコミプランバリュー", "uq-otoku"), 660);
  assert.equal(amt("UQ mobile コミコミプランバリュー", "uq-oyako"), 1100);
  assert.equal(amt("UQ mobile コミコミプランバリュー", "uq-home"), undefined);
  assert.equal(amt("UQ mobile トクトクプラン2", "uq-oyako"), 1100);
  assert.equal(amt("UQ mobile トクトクプラン2", "uq-60"), 1100);
});

test("割引: バリューリンク(マネ活なし)で家族割3人以上+スマートバリュー+カード割", () => {
  const plan = PLANS.find((p) => p.name === "auバリューリンクプラン")!;
  const u = calcUsage({ ...newEstimateInput(), planId: plan.id, discountIds: ["smart-value", "family-3", "aupay-card"] });
  assert.equal(u.planPrice, 8008);
  assert.equal(u.net, 8008 - 1100 - 1210 - 220); // 公式の支払例 5,478円
  assert.equal(u.net, 5478);
});

test("バリューリンクでPontaパスを外しても小計は下がらない(実機の確認)", () => {
  const base = newEstimateInput();
  const planId = PLANS.find((p) => p.kind === "valuelink")!.id;
  const b = calcUsage({ ...base, planId, planPriceManual: 8008 });
  const c = calcUsage({ ...base, planId, planPriceManual: 8008, removedIncluded: ["Pontaパス(プランに含む)"] });
  assert.equal(b.subtotal, c.subtotal);
});

test("マネ活特典を選んだときだけ mane=true(画面で「実質」と表示)", () => {
  const base = newEstimateInput();
  const planId = "valuelink-moneykatsu2";
  assert.equal(calcUsage({ ...base, planId }).mane, false);
  assert.equal(calcUsage({ ...base, planId, campaignIds: ["mane-tsushin"] }).mane, true);
});

test("シニアバリュー: 4,048円 −1,100円 −220円 = 2,728円(au公式の料金例)", () => {
  const plan = PLANS.find((p) => p.kind === "senior" && p.name.startsWith("シニアバリュープラン"))!;
  const u = calcUsage({ ...newEstimateInput(), planId: plan.id, discountIds: ["smart-value", "jibun-bank"], aupay: false });
  assert.equal(u.planPrice, 4048);
  assert.equal(u.net, 2728);
});

test("UQ トクトクプラン2: 公式の料金例(自宅 5GB超2,728/5GB以下1,628、家族 5GB超3,278/5GB以下2,178)", () => {
  const planId = "uq-tokutoku2";
  const calc = (ids: string[]) => calcUsage({ ...newEstimateInput(), planId, discountIds: ids, aupay: true }).net;
  assert.equal(calc(["uq-home"]), 2728);
  assert.equal(calc(["uq-home", "uq-5gb"]), 1628);
  assert.equal(calc(["uq-family"]), 3278);
  assert.equal(calc(["uq-family", "uq-5gb"]), 2178);
});

test("UQ 通話オプション: トクトクプラン2 +660/+880/+1,980、コミコミ 通話放題 +1,100", () => {
  const u = (planId: string, callOption: string) => calcUsage({ ...newEstimateInput(), planId, callOption: callOption as never, discountIds: [], aupay: false }).planPrice;
  assert.equal(u("uq-tokutoku2", "通話パック60"), 4708);
  assert.equal(u("uq-tokutoku2", "通話放題ライト"), 4928);
  assert.equal(u("uq-tokutoku2", "通話放題"), 6028);
  assert.equal(u("uq-komikomi-value", "通話放題"), 4928);
});

test("CP(端末値引き)は店頭値引きに加算され、端末代金から引かれる", () => {
  const none = calcDevice({ ...base, price: 268800, program: "通常割賦" as const, count: 0 })!;
  const cp = calcDevice({ ...base, price: 268800, program: "通常割賦" as const, count: 0, campaignIds: ["dev-gold"] })!;
  assert.equal(cp.campaignDiscount, 16500);
  assert.equal(cp.storeNow, none.storeNow - 16500);
  // 手入力の店頭値引きと合算される
  const both = calcDevice({ ...base, price: 268800, storeDiscount: 1000, program: "通常割賦" as const, count: 24, campaignIds: ["dev-zutto", "dev-gold"] })!;
  assert.equal(both.campaignDiscount, 22000);
  assert.equal(both.netBurden, 268800 - 1000 - 22000);
});

test("UQ: コミコミおトク割で3,828→3,168円、5GB以下割引と親子応援割は併用不可", () => {
  const n = newEstimateInput();
  const r = calcUsage({ ...n, planId: "uq-komikomi-value", callOption: "オプション無し", discountIds: ["uq-otoku"], aupay: false });
  assert.equal(r.net, 3168);
  const d = discountsFor(PLANS.find((p) => p.id === "uq-tokutoku2"));
  assert.equal(d.find((x) => x.id === "uq-5gb")?.group, d.find((x) => x.id === "uq-oyako")?.group);
});

test("au: 割引適用後の基本月額が参考資料(総合一覧 12章)の表と一致する", () => {
  const run = (name: string, ids: string[], aupay = true) => {
    const p = PLANS.find((x) => x.name === name)!;
    return calcUsage({ ...newEstimateInput(), planId: p.id, callOption: "オプション無し", discountIds: ids, aupay }).net;
  };
  const all = ["smart-value", "family-3"];
  assert.equal(run("auバリューリンクプラン", all), 5478);
  assert.equal(run("auバリューリンクプラン", [...all, "au-1gb"]), 3828);
  assert.equal(run("使い放題MAX+", all), 5258);
  assert.equal(run("使い放題MAX+", [...all, "au-1gb"]), 3608);
  assert.equal(run("スマホミニプラン+ (〜1GB)", all), 2398);
  assert.equal(run("スマホミニプラン+ (1GB超〜3GB)", all), 4048);
  assert.equal(run("スマホミニプラン+ (3GB超〜5GB)", all), 5698);
  assert.equal(run("U18バリュープラン (〜3GB)", all), 1078);
  assert.equal(run("U18バリュープラン (3GB超〜20GB)", all), 2728);
  assert.equal(run("U12バリュープラン 5G", ["u12-family"]), 550);
  assert.equal(run("シニアバリュープラン 5G", ["smart-value", "jibun-bank"], false), 2728);
});

test("割引を入れると分割支払金(端末代金-割引)も減る", () => {
  const r = calcDevice({ ...base, price: 268800, storeDiscount: 1000, pointDiscount: 2000, campaignIds: ["dev-gold"] })!;
  assert.equal(r.installmentTotal, 268800 - 1000 - 2000 - 16500);
});
