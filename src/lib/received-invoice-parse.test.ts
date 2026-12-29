import assert from "node:assert/strict";
import { test } from "node:test";
import { parseInvoiceText } from "./received-invoice-parse";

test("よくある形式", () => {
  const r = parseInvoiceText("請求書\n発行日\t2026年12月31日\n株式会社K.J 御中\n株式会社サンプル\nご請求金額\t¥110,000-\n小計\t100,000\n消費税\t10,000\n合計\t110,000\nお支払期限:2027年1月29日\n振込先 サンプル銀行 カ)サンプル");
  assert.deepEqual(r, { vendorName: "株式会社サンプル", amount: 110000, dueDate: "2027-01-29", registrationNo: null });
});

test("金額の次の行・令和表記", () => {
  const r = parseInvoiceText("御請求書\nサンプル合同会社\n請求金額(税込)\n55,000円\n支払期日 令和9年2月26日");
  assert.deepEqual(r, { vendorName: "サンプル合同会社", amount: 55000, dueDate: "2027-02-26", registrationNo: null });
});

test("迷うときは空欄", () => {
  const r = parseInvoiceText("株式会社A\n株式会社B\n請求金額 ¥1,000\n請求金額 ¥2,000\n支払期限 翌月末");
  assert.deepEqual(r, { vendorName: null, amount: null, dueDate: null, registrationNo: null });
});

test("税抜・小計だけなら金額は拾わない", () => {
  assert.equal(parseInvoiceText("小計 100,000\n合計(税抜) 100,000").amount, null);
});

test("読めない金額の次の行にある小計は拾わない", () => {
  assert.equal(parseInvoiceText("ご請求金額\t別紙参照\n小計\t100,000").amount, null);
});
