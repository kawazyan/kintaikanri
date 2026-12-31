import test from "node:test";
import assert from "node:assert/strict";
import { findIssues, askItems, monthCheckMessage, monthCheckTarget, pendingMessage, staffCheckMessage, answerDetail, timeDetail } from "./month-check";

const jst = (s: string) => new Date(`${s}:00+09:00`);

test("抜けを種類ごとに拾う", () => {
  const r = findIssues({
    name: "テスト　太郎",
    shifts: [{ startTime: jst("2026-12-01T10:00") }, { startTime: jst("2026-12-02T10:00") }, { startTime: jst("2026-12-03T10:00") }],
    clocks: [
      { type: "IN", timestamp: jst("2026-12-01T10:16") },
      { type: "IN", timestamp: jst("2026-12-04T09:00") },
      { type: "OUT", timestamp: jst("2026-12-04T18:00") },
    ],
    absenceDates: ["2026-12-03"],
  });
  assert.deepEqual([r.noIn, r.noOut, r.noShift, r.late], [["2026-12-02"], ["2026-12-01"], ["2026-12-04"], ["2026-12-01"]]);
  assert.match(monthCheckMessage("2026-12", [r], "u"), /■テスト 太郎\n・出勤打刻なし: 2日/);
});

test("シフトを出さない人は「シフトなし」に出さない", () => {
  const r = findIssues({ name: "a", shifts: [], clocks: [{ type: "IN", timestamp: jst("2026-12-01T10:00") }], absenceDates: [] });
  assert.deepEqual(r.noShift, []);
});

test("送る時: 月末は全員退勤後、その後は毎朝9時台に前の月", () => {
  assert.equal(monthCheckTarget(jst("2026-12-31T18:05"), true), "2026-12");
  assert.equal(monthCheckTarget(jst("2026-12-31T18:05"), false), null);
  assert.equal(monthCheckTarget(jst("2026-12-30T09:00"), true), null); // 11月分は聞かない
  assert.equal(monthCheckTarget(jst("2027-01-01T08:59"), false), null);
  assert.equal(monthCheckTarget(jst("2027-01-01T09:00"), false), "2026-12");
  assert.equal(monthCheckTarget(jst("2027-01-20T09:59"), false), "2026-12");
  assert.equal(monthCheckTarget(jst("2027-01-20T10:00"), false), null);
  assert.equal(monthCheckTarget(jst("2027-02-01T09:00"), false), "2027-01");
});

test("本人向け: 遅れは聞かず、期限とリンクを入れる", () => {
  const items = askItems({ name: "テスト　太郎", noIn: ["2026-12-20"], noOut: ["2026-12-07"], noShift: [], late: ["2026-12-05"] });
  assert.deepEqual(items.map((x) => x.date), ["2026-12-07", "2026-12-20"]);
  const m = staffCheckMessage("2026-12", "テスト　太郎", items, "2027-01-01", "https://example.com/x");
  assert.match(m, /今日\(1\/1\)中/);
  assert.match(m, /テストさん、お疲れさまです/);
  assert.match(m, /・12\/7\(月\)\n　シフト(あり|なし)\n　退勤の打刻なし/);
  assert.match(m, /・12\/20\(日\)\n　シフトあり\n　打刻なし/);
  assert.match(pendingMessage("2026-12", [{ name: "a", count: 2, hasGroup: false }], "u"), /・a 2件\(LINE未登録\)/);
});

test("遅刻・早退の時間は入力した分だけ残す", () => {
  assert.equal(timeDetail({ in: "10:15", out: "" }), "出勤 10:15");
  assert.equal(timeDetail({ in: "10:15", out: "17:00" }), "出勤 10:15　退勤 17:00");
  assert.equal(timeDetail({ in: "", out: "25:00" }), "");
  assert.equal(answerDetail("LATE_EARLY", "退勤 16:00"), "退勤 16:00");
  assert.equal(answerDetail("ABSENT_SUB", "2026-12-05"), "振替日 12/5");
});

test("翌月のシフトが未入力の人には、入力のお願いを足す", async () => {
  const { staffCheckMessage, nextMonth, shiftMissingLines } = await import("./month-check");
  assert.equal(nextMonth("2026-12"), "2027-01");
  const shift = { month: "2027-01", url: "https://example.com/shift" };
  const only = staffCheckMessage("2026-12", "見本　太郎", [], "2026-12-31", "https://example.com/c", shift);
  assert.match(only, /【シフト入力のお願い】1月分/);
  assert.doesNotMatch(only, /確認したい日/);
  const both = staffCheckMessage("2026-12", "見本　太郎", [{ date: "2026-12-20", issue: "NO_IN" }], "2026-12-31", "https://example.com/c", shift);
  assert.match(both, /確認したい日[\s\S]*■1月のシフト[\s\S]*example\.com\/shift/);
  assert.equal(shiftMissingLines("2027-01", []), "");
});
