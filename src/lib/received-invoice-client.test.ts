import assert from "node:assert/strict";
import { test } from "node:test";
import { matchVendorClient, normalizeRegNo } from "./received-invoice-client";
import { parseInvoiceText } from "./received-invoice-parse";

const clients = [
  { id: "a", name: "株式会社テスト商事", invoiceRegNo: "T1111111111111" },
  { id: "b", name: "サンプル工房", invoiceRegNo: null },
];

test("番号の表記を揃える", () => {
  assert.equal(normalizeRegNo("T123"), null);
  assert.equal(normalizeRegNo("ｔ1111 1111 11111"), "T1111111111111");
});

test("番号を優先し、なければ会社名", () => {
  assert.equal(matchVendorClient(clients, "T1111111111111", "別の名前")?.id, "a");
  assert.equal(matchVendorClient(clients, "T2222222222222", "サンプル 工房")?.id, "b");
  assert.equal(matchVendorClient(clients, "T2222222222222", "株式会社テスト商事"), null);
  assert.equal(matchVendorClient(clients, null, null), null);
});

test("PDFの文字から登録番号を拾う(2種類あれば拾わない)", () => {
  assert.equal(parseInvoiceText("登録番号: T1234567890123").registrationNo, "T1234567890123");
  assert.equal(parseInvoiceText("T1234567890123\nT9999999999999").registrationNo, null);
  assert.equal(parseInvoiceText("TEL 0000\nT12345678901234").registrationNo, null);
});
