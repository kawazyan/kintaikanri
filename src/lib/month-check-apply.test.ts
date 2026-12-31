import assert from "node:assert/strict";
import { test } from "node:test";
import { planApply, type ApplyInput } from "./month-check-apply";

const at = (s: string) => new Date(`${s}:00+09:00`);
const base: ApplyInput = {
  date: "2026-12-20",
  issue: "NO_IN",
  choice: "ON_TIME",
  detail: null,
  shifts: [{ id: "s", startTime: at("2026-12-20T10:00"), endTime: at("2026-12-20T18:00"), storeName: "見本店" }],
  clocks: [],
  targetHasShift: false,
  now: at("2026-12-31T12:00"),
};
const summary = (x: Partial<ApplyInput>) => {
  const p = planApply({ ...base, ...x });
  return p.ok ? p.summary : `NG ${p.reason}`;
};

test("定時どおりはシフトの時間で打刻を入れる", () => {
  assert.equal(summary({}), "出勤 10:00・退勤 18:00 の打刻を入れる");
  assert.equal(summary({ issue: "NO_OUT", clocks: [{ type: "IN", timestamp: at("2026-12-20T09:55") }] }), "退勤 18:00 の打刻を入れる");
});

test("遅刻・早退は回答の時間を使う。ある打刻は上書きしない", () => {
  assert.equal(summary({ choice: "LATE_EARLY", detail: "出勤 10:30" }), "出勤 10:30・退勤 18:00 の打刻を入れる");
  assert.match(summary({ issue: "NO_OUT", choice: "LATE_EARLY", detail: "出勤 10:30", clocks: [{ type: "IN", timestamp: at("2026-12-20T09:55") }] }), /^NG/);
  assert.match(summary({ choice: "LATE_EARLY", detail: "退勤 09:00" }), /^NG/);
});

test("欠勤・振替・シフト変更", () => {
  assert.equal(summary({ choice: "ABSENT" }), "欠勤として登録する");
  assert.equal(summary({ choice: "ABSENT_SUB", detail: "2026-12-24" }), "12/20のシフトを取り消して、12/24に振り替える");
  assert.equal(summary({ choice: "SHIFT_CHANGE", detail: "2026-12-24" }), "シフトを12/24に移す");
  assert.match(summary({ choice: "SHIFT_CHANGE", detail: "2026-12-24", targetHasShift: true }), /^NG/);
});

test("迷う形は反映しない", () => {
  assert.match(summary({ issue: "NO_SHIFT", shifts: [] }), /^NG/);
  assert.match(summary({ now: at("2026-12-20T12:00") }), /^NG/);
  assert.match(summary({ choice: "ABSENT", clocks: [{ type: "OUT", timestamp: at("2026-12-20T18:00") }] }), /^NG/);
});
