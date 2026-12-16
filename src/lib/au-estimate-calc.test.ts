import { test } from "node:test";
import assert from "node:assert/strict";
import { calcDevice, calcEstimate, newEstimateInput, splitPayments } from "./au-estimate-calc";

const base = { storeDiscount: 0, pointDiscount: 0, program: "スマトク+" as const, count: 24, campaignIds: [] };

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
