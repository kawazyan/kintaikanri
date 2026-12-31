// 打刻の回答を、打刻・欠勤・シフトにどう反映するかを決める(純粋な関数。DBに触れない)。
// 判断に迷う形は反映せず、手で直してもらう。ある打刻は上書きしない。
import { combineJstDateAndTime, jstDayRange, toJstDateValue, toJstTimeValue } from "./time";
import { md } from "./month-check";

export type ApplyShift = { id: string; startTime: Date; endTime: Date; storeName: string };
export type ApplyInput = {
  date: string;
  issue: string;
  choice: string;
  detail: string | null; // 振替日・変更後の日、または遅刻・早退の時間
  shifts: ApplyShift[]; // その日のシフト(キャンセル除く)
  clocks: { type: "IN" | "OUT"; timestamp: Date }[]; // その日の打刻
  targetHasShift: boolean; // 振替日・変更後の日に、すでにシフトがあるか
  now: Date;
};
export type NewClock = { type: "IN" | "OUT"; timestamp: Date };
export type Plan =
  | { ok: false; reason: string }
  | { ok: true; summary: string; shift: ApplyShift; action: { kind: "CLOCK"; clocks: NewClock[] } | { kind: "ABSENCE" } | { kind: "TRANSFER" | "MOVE"; startTime: Date; endTime: Date } };

const ng = (reason: string): Plan => ({ ok: false, reason });

export function planApply(x: ApplyInput): Plan {
  if (x.issue === "NO_SHIFT") return ng("シフトがない日です");
  if (x.shifts.length === 0) return ng("シフトがない日です");
  if (x.shifts.length > 1) return ng("同じ日にシフトが複数あります");
  const shift = x.shifts[0];
  const has = (t: "IN" | "OUT") => x.clocks.some((c) => c.type === t);

  if (x.choice === "ON_TIME" || x.choice === "LATE_EARLY") {
    if (x.now < shift.endTime) return ng("シフトがまだ終わっていません");
    const answered = (word: string) => {
      const t = x.choice === "LATE_EARLY" ? x.detail?.match(new RegExp(`${word} (\\d\\d:\\d\\d)`))?.[1] : undefined;
      return t ? combineJstDateAndTime(x.date, t) : null;
    };
    // 打刻がある側の時間を回答されたら、上書きせずに手で直してもらう。
    if ((has("IN") && answered("出勤")) || (has("OUT") && answered("退勤"))) return ng("すでに打刻がある時間の回答です");
    const inTime = x.clocks.find((c) => c.type === "IN")?.timestamp ?? answered("出勤") ?? shift.startTime;
    const outTime = x.clocks.find((c) => c.type === "OUT")?.timestamp ?? answered("退勤") ?? shift.endTime;
    if (outTime <= inTime) return ng("退勤が出勤より前になります");
    const clocks: NewClock[] = [];
    if (!has("IN")) clocks.push({ type: "IN", timestamp: inTime });
    if (!has("OUT")) clocks.push({ type: "OUT", timestamp: outTime });
    if (!clocks.length) return ng("打刻はすでにあります");
    const summary = `${clocks.map((c) => `${c.type === "IN" ? "出勤" : "退勤"} ${toJstTimeValue(c.timestamp)}`).join("・")} の打刻を入れる`;
    return { ok: true, summary, shift, action: { kind: "CLOCK", clocks } };
  }

  if (x.clocks.length) return ng("この日は打刻があります");
  if (x.choice === "ABSENT") {
    if (x.now < jstDayRange(shift.startTime).start) return ng("まだ先の日です");
    return { ok: true, summary: "欠勤として登録する", shift, action: { kind: "ABSENCE" } };
  }
  if (x.choice === "ABSENT_SUB" || x.choice === "SHIFT_CHANGE") {
    const d = x.detail ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d === x.date) return ng("日付が正しくありません");
    if (x.targetHasShift) return ng(`${md(d)}にはすでにシフトがあります`);
    const startTime = combineJstDateAndTime(d, toJstTimeValue(shift.startTime));
    if (toJstDateValue(startTime) !== d) return ng("日付が正しくありません");
    const endTime = new Date(startTime.getTime() + (shift.endTime.getTime() - shift.startTime.getTime()));
    const transfer = x.choice === "ABSENT_SUB";
    const summary = transfer ? `${md(x.date)}のシフトを取り消して、${md(d)}に振り替える` : `シフトを${md(d)}に移す`;
    return { ok: true, summary, shift, action: { kind: transfer ? "TRANSFER" : "MOVE", startTime, endTime } };
  }
  return ng("反映できない回答です");
}
