"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { combineJstDateAndTime } from "@/lib/time";

export type ImportRow = { line: number; ok: boolean; message: string };
export type ImportState = { rows: ImportRow[]; created: number; done: boolean };

const HEADER = ["日付", "社員コード", "氏名", "現場名", "現場住所", "開始", "終了"];

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function normDate(s: string): string | null {
  const m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}
function normTime(s: string): string | null {
  const m = s.replace("：", ":").match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

export async function importShifts(_prev: ImportState, formData: FormData): Promise<ImportState> {
  await requireAdmin();
  const text = String(formData.get("csv") ?? "").replace(/^﻿/, "");
  const commit = formData.get("commit") === "1";
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows: ImportRow[] = [];
  if (!lines.length) return { rows: [{ line: 0, ok: false, message: "CSVが空です。" }], created: 0, done: false };

  let start = 0;
  if (splitCsvLine(lines[0])[0] === HEADER[0]) start = 1;
  const staffList = await prisma.staff.findMany({ where: { status: "ACTIVE" }, select: { id: true, employeeCode: true, name: true } });
  let created = 0;

  for (let i = start; i < lines.length; i++) {
    const lineNo = i + 1;
    const [d, code, name, site, siteAddress, st, en, carrier] = splitCsvLine(lines[i]);
    const date = normDate(d ?? "");
    const s = normTime(st ?? "");
    const e = normTime(en ?? "");
    const staff = staffList.find((x) => x.employeeCode === code) ?? staffList.find((x) => x.name.replace(/\s/g, "") === (name ?? "").replace(/\s/g, ""));
    const errs: string[] = [];
    if (!date) errs.push("日付の形が違います（例 2026/12/20）");
    if (!staff) errs.push(`スタッフが見つかりません（${code || name || "空欄"}）`);
    if (!site) errs.push("現場名が空欄です");
    if (!s || !e) errs.push("開始・終了の時刻の形が違います（例 10:00）");
    if (errs.length) { rows.push({ line: lineNo, ok: false, message: errs.join(" / ") }); continue; }

    const startTime = combineJstDateAndTime(date!, s!);
    let endTime = combineJstDateAndTime(date!, e!);
    if (endTime <= startTime) endTime = new Date(endTime.getTime() + 24 * 3600 * 1000);
    const dup = await prisma.shift.findFirst({ where: { staffId: staff!.id, startTime, cancelledAt: null } });
    if (dup) { rows.push({ line: lineNo, ok: false, message: `${staff!.name} ${date} ${s} は登録済みのためスキップ` }); continue; }

    if (commit) {
      await prisma.shift.create({
        data: { staffId: staff!.id, workType: "SPOT", carrier: carrier || "—", storeName: site!, startTime, endTime },
      });
      await prisma.staffSite.upsert({
        where: { staffId_siteName: { staffId: staff!.id, siteName: site! } },
        create: { staffId: staff!.id, siteName: site!, siteAddress: siteAddress || null },
        update: siteAddress ? { siteAddress } : {},
      });
      created++;
    }
    rows.push({ line: lineNo, ok: true, message: `${staff!.name}　${date} ${s}〜${e}　${site}${siteAddress ? `（${siteAddress}）` : ""}` });
  }
  if (commit) {
    revalidatePath("/admin/shifts");
    revalidatePath("/expenses");
  }
  return { rows, created, done: commit };
}
