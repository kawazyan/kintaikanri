// 打刻の確認の記録(送信・回答・反映)。管理画面と取引先の画面で同じものを出す。
import { answerDetail, CHOICES, type Choice } from "./month-check";
import { toJstDateValue, toJstTimeValue } from "./time";

export type Send = { day: string; sentAt: Date };
export type LoggedAnswer = { choice: string; substituteDate: string | null; updatedAt: Date; appliedAt: Date | null };

const stamp = (d: Date) => {
  const [, m, day] = toJstDateValue(d).split("-").map(Number);
  return `${m}/${day} ${toJstTimeValue(d)}`;
};

// date の項目の記録。送信は、その日以降で最初に送ったもの。
export function checkLog(date: string, sends: Send[], answer: LoggedAnswer | undefined): string[] {
  const sent = sends.filter((s) => s.day >= date).sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime())[0];
  const lines: string[] = [];
  if (sent) lines.push(`打刻の確認を送信　${stamp(sent.sentAt)}`);
  if (answer) {
    const label = CHOICES[answer.choice as Choice] ?? answer.choice;
    const detail = answer.substituteDate ? `　${answerDetail(answer.choice, answer.substituteDate)}` : "";
    lines.push(`本人が回答　${stamp(answer.updatedAt)}　${label}${detail}`);
    if (answer.appliedAt) lines.push(`反映　${stamp(answer.appliedAt)}`);
  } else if (sent) lines.push("回答待ち");
  return lines;
}
