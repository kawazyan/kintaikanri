// 月末の打刻チェック(純粋な関数。DBに触れないのでテストできる)。
// 出るもの: ①シフトがあるのに出勤打刻がない日(欠勤申請のある日は除く) ②出勤はあるが退勤がない日
// ③シフトがないのに出勤打刻がある日(その月にシフトが1件もない人は除く) ④シフト開始から15分を超えた出勤打刻。
import { toJstDateValue, toJstTimeValue } from "./time";

export const LATE_MINUTES = 15;

export type CheckStaff = {
  name: string;
  shifts: { startTime: Date }[]; // キャンセル済みを除いた、対象月のシフト
  clocks: { type: "IN" | "OUT"; timestamp: Date }[];
  absenceDates: string[]; // YYYY-MM-DD
};

export type StaffIssues = { name: string; noIn: string[]; noOut: string[]; noShift: string[]; late: string[] };

export function findIssues(staff: CheckStaff): StaffIssues {
  const shiftStart = new Map<string, number>(); // 日付 → その日の一番早いシフト開始
  for (const s of staff.shifts) {
    const d = toJstDateValue(s.startTime);
    shiftStart.set(d, Math.min(shiftStart.get(d) ?? Infinity, s.startTime.getTime()));
  }
  const firstIn = new Map<string, number>();
  const hasOut = new Set<string>();
  for (const c of staff.clocks) {
    const d = toJstDateValue(c.timestamp);
    if (c.type === "OUT") hasOut.add(d);
    else firstIn.set(d, Math.min(firstIn.get(d) ?? Infinity, c.timestamp.getTime()));
  }
  const absent = new Set(staff.absenceDates);
  const noIn = [...shiftStart.keys()].filter((d) => !firstIn.has(d) && !absent.has(d)).sort();
  const noOut = [...firstIn.keys()].filter((d) => !hasOut.has(d)).sort();
  const noShift = shiftStart.size ? [...firstIn.keys()].filter((d) => !shiftStart.has(d)).sort() : [];
  const late = [...firstIn]
    .filter(([d, t]) => shiftStart.has(d) && t - shiftStart.get(d)! > LATE_MINUTES * 60_000)
    .map(([d]) => d)
    .sort();
  return { name: staff.name, noIn, noOut, noShift, late };
}

// この仕組みを使い始める月。これより前の月は聞かない。
export const FIRST_MONTH = "2026-12";

// いま送る対象の月(YYYY-MM)。送る時間でなければ null。
// ・月末日: その日にシフトがある全員が出勤・退勤を打刻し終えたら(todayDone)、その月
// ・毎朝9時台: 前の月(回答がそろうまで毎朝送る。次の月末まで)
export function monthCheckTarget(now: Date, todayDone: boolean): string | null {
  const today = toJstDateValue(now);
  const tomorrow = toJstDateValue(new Date(now.getTime() + 24 * 60 * 60_000));
  let target: string | null = null;
  if (tomorrow.slice(0, 7) !== today.slice(0, 7) && todayDone) target = today.slice(0, 7);
  else if (toJstTimeValue(now).startsWith("09:")) {
    const lastDayOfPrevious = new Date(`${today.slice(0, 7)}-01T00:00:00+09:00`).getTime() - 1;
    target = toJstDateValue(new Date(lastDayOfPrevious)).slice(0, 7);
  }
  return target && target >= FIRST_MONTH ? target : null;
}

export const ISSUE_LABELS = { NO_IN: "出勤打刻なし", NO_OUT: "退勤打刻なし", NO_SHIFT: "シフトなしの打刻" } as const;
export type Issue = keyof typeof ISSUE_LABELS;

export const CHOICES = {
  ON_TIME: "定時どおり勤務",
  LATE_EARLY: "遅刻・早退",
  ABSENT_SUB: "欠勤(振替あり)",
  ABSENT: "欠勤(振替なし)",
  SHIFT_CHANGE: "シフト変更",
} as const;
export type Choice = keyof typeof CHOICES;

// 続けて日付を聞く回答と、その日付の呼び方。日付は substituteDate に入れる。
export const DATE_LABELS: Partial<Record<string, string>> = { ABSENT_SUB: "振替日", SHIFT_CHANGE: "変更後の日" };

// 遅刻・早退の時刻。時刻も substituteDate の列に「出勤 10:15　退勤 17:00」の形で入れる。
export const TIME_FIELDS = [
  { key: "in", word: "出勤", label: "遅刻した場合：出勤した時間" },
  { key: "out", word: "退勤", label: "早退した場合：退勤した時間" },
] as const;

export function timeDetail(times: { in: string; out: string }) {
  return TIME_FIELDS.filter((f) => /^([01]\d|2[0-3]):[0-5]\d$/.test(times[f.key]))
    .map((f) => `${f.word} ${times[f.key]}`)
    .join("　");
}

export function answerDetail(choice: string, value: string | null) {
  if (!value) return "";
  if (choice === "LATE_EARLY") return value;
  return `${DATE_LABELS[choice] ?? "日付"} ${md(value)}`;
}

// hasOut・hasShift は本人に送る文の「現状」に使う(未指定は、退勤打刻なし・シフトあり)。
export type OpenItem = { date: string; issue: Issue; hasOut?: boolean; hasShift?: boolean };

// 回答してもらう項目(日付順)。遅れは聞かない。
export function askItems(r: StaffIssues): OpenItem[] {
  return ([["NO_IN", r.noIn], ["NO_OUT", r.noOut], ["NO_SHIFT", r.noShift]] as const)
    .flatMap(([issue, ds]) => ds.map((date) => ({ date, issue })))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const itemKey = (x: { date: string; issue: string }) => `${x.date}|${x.issue}`;

const days = (ds: string[]) => `${ds.map((d) => Number(d.slice(8))).join("・")}日`;

export function monthCheckMessage(yearMonth: string, results: StaffIssues[], url: string): string {
  const rows: [keyof Omit<StaffIssues, "name">, string][] = [
    ["noIn", "出勤打刻なし"],
    ["noShift", "シフトなしの打刻"],
    ["late", `${LATE_MINUTES}分超の遅れ打刻`],
    ["noOut", "退勤打刻なし"],
  ];
  const lines = [`【月末の打刻チェック】${Number(yearMonth.slice(5))}月分`];
  const bad = results.filter((r) => rows.some(([k]) => r[k].length));
  if (!bad.length) return [...lines, "打刻の抜けはありません。"].join("\n");
  for (const r of bad) {
    lines.push("", `■${r.name.replace(/　/g, " ")}`);
    for (const [k, label] of rows) if (r[k].length) lines.push(`・${label}: ${days(r[k])}`);
  }
  lines.push("", "出勤打刻なしの日は、請求・支払いから漏れる可能性があります。", `▼打刻の確認\n${url}`);
  return lines.join("\n");
}

export const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;

// 本人のグループに送る文。open は未回答の項目。
const weekday = (d: string) => "日月火水木金土"[new Date(`${d}T00:00:00Z`).getUTCDay()];

// その日の今の記録(シフトと打刻)。
function statusLines(x: OpenItem): string[] {
  if (x.issue === "NO_SHIFT") return ["　シフトなし", "　打刻あり"];
  if (x.issue === "NO_OUT") return [x.hasShift === false ? "　シフトなし" : "　シフトあり", "　退勤の打刻なし"];
  return ["　シフトあり", x.hasOut ? "　出勤の打刻なし" : "　打刻なし"];
}

// shift は翌月のシフトが未入力の人だけに渡す。抜けの確認と1通にまとめる。
export type ShiftAsk = { month: string; url: string }; // month は翌月(YYYY-MM)

export function staffCheckMessage(yearMonth: string, name: string, open: OpenItem[], today: string, url: string, shift?: ShiftAsk): string {
  const no = shift ? Number(shift.month.slice(5)) : 0;
  const hello = [`${name.split(/[\s\u3000]+/)[0]}さん、お疲れさまです！`, "AI管理者です。", ""];
  if (shift && !open.length) {
    return [
      `【シフト入力のお願い】${no}月分`,
      ...hello,
      `${no}月のシフトが`,
      "まだ入っていないようです。",
      "",
      `お手数ですが、今日(${md(today)})中に`,
      "下のリンクから入力してください。",
      "▼",
      shift.url,
      "",
      "※AIなので返信はいりません。",
    ].join("\n");
  }
  return [
    `【打刻の確認】${Number(yearMonth.slice(5))}月分`,
    ...hello,
    "■確認したい日",
    ...open.flatMap((x) => [`・${md(x.date)}(${weekday(x.date)})`, ...statusLines(x)]),
    "",
    "■お願い",
    `お手数ですが、今日(${md(today)})中に`,
    "下のリンクから教えてください。",
    "▼",
    url,
    "",
    ...(shift ? [`■${no}月のシフト`, "まだ入っていないようです。", "こちらから入力してください。", "▼", shift.url, ""] : []),
    "※AIなので返信はいりません。",
    "　回答後の報告も大丈夫です。",
  ].join("\n");
}

export type AnsweredItem = { date: string; choice: string; detail: string | null; result: { ok: true; summary: string } | { ok: false; reason: string } };

// 本人が回答したときに、全体のグループへ送る知らせ。
export function answerMessage(name: string, answers: AnsweredItem[], url: string): string {
  return [
    `【打刻の回答】${name.split(/[\s\u3000]+/)[0]}さん`,
    ...answers.flatMap((a) => [
      `・${md(a.date)}(${weekday(a.date)}) ${CHOICES[a.choice as Choice] ?? a.choice}${a.detail ? `　${answerDetail(a.choice, a.detail)}` : ""}`,
      a.result.ok ? `　反映しました：${a.result.summary}` : `　⚠️反映できません(${a.result.reason})。手で直してください`,
    ]),
    "",
    "請求書の下書きは自動で直します(結果は別で知らせます)",
    "▼",
    url,
  ].join("\n");
}

// 2回目以降の朝に、全体のグループへ送る未回答の一覧。
export function pendingMessage(yearMonth: string, pending: { name: string; count: number; hasGroup: boolean }[], url: string): string {
  return [
    `【打刻の確認】${Number(yearMonth.slice(5))}月分の未回答`,
    "",
    ...pending.map((p) => `・${p.name.replace(/　/g, " ")} ${p.count}件${p.hasGroup ? "" : "(LINE未登録)"}`),
    "",
    `▼回答を見る\n${url}`,
  ].join("\n");
}

export const nextMonth = (yearMonth: string) => {
  const [y, m] = yearMonth.split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
};

// 全体のグループへの一覧に足す、翌月のシフトが未入力の人。
export function shiftMissingLines(month: string, names: string[]): string {
  if (!names.length) return "";
  return [`■${Number(month.slice(5))}月のシフト未入力`, ...names.map((n) => `・${n.replace(/　/g, " ")}`)].join("\n");
}
