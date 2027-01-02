import { test } from "node:test";
import assert from "node:assert/strict";
import { earliestDesiredDate } from "./transfer-date";

test("希望振込日の最短は、日本時間の翌日", () => {
  assert.equal(earliestDesiredDate(new Date("2027-01-02T04:07:00Z")), "2027-01-03");
  // 日本時間の 23:59 と 0:00 の境目
  assert.equal(earliestDesiredDate(new Date("2027-01-02T14:59:00Z")), "2027-01-03");
  assert.equal(earliestDesiredDate(new Date("2027-01-02T15:00:00Z")), "2027-01-04");
  // 年またぎ
  assert.equal(earliestDesiredDate(new Date("2026-12-31T00:00:00Z")), "2027-01-01");
});
