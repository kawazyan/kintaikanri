import { normalizeCompanyName } from "@/lib/estimate-client";

// 受取請求書を取引先に紐づける(純粋なロジック。DBには触れない)。
export type VendorClient = { id: string; name: string; invoiceRegNo: string | null };

// インボイス登録番号: T＋13桁。全角・空白・ハイフンは吸収する。形が違えば null。
export function normalizeRegNo(value: string) {
  const s = value.normalize("NFKC").replace(/[\s\-‐−ー]/g, "").toUpperCase();
  return /^T\d{13}$/.test(s) ? s : null;
}

// 登録番号が一致する取引先を優先。なければ会社名で照合する(番号が食い違う会社には紐づけない)。
export function matchVendorClient<T extends VendorClient>(clients: T[], regNo: string | null, name: string | null): T | null {
  if (regNo) {
    const byNo = clients.find((c) => c.invoiceRegNo === regNo);
    if (byNo) return byNo;
  }
  const n = normalizeCompanyName(name ?? "");
  if (!n) return null;
  return clients.find((c) => normalizeCompanyName(c.name) === n && (!regNo || !c.invoiceRegNo || c.invoiceRegNo === regNo)) ?? null;
}
