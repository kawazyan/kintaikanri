import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLog } from "./month-check-log";

const at = (s: string) => new Date(`${s}:00+09:00`);
const sends = [
  { day: "2027-01-01", sentAt: at("2027-01-01T09:00") },
  { day: "2026-12-31", sentAt: at("2026-12-31T19:05") },
];

test("送信・回答・反映を時刻つきで出す", () => {
  assert.deepEqual(checkLog("2026-12-20", sends, { choice: "ON_TIME", substituteDate: null, updatedAt: at("2026-12-31T19:20"), appliedAt: at("2026-12-31T19:30") }), [
    "打刻の確認を送信　12/31 19:05",
    "本人が回答　12/31 19:20　定時どおり勤務",
    "反映　12/31 19:30",
  ]);
});

test("未回答は回答待ち。送っていなければ何も出さない", () => {
  assert.deepEqual(checkLog("2026-12-20", sends, undefined), ["打刻の確認を送信　12/31 19:05", "回答待ち"]);
  assert.deepEqual(checkLog("2026-12-20", [], undefined), []);
});
