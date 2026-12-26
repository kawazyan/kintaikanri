import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import "@/lib/esign-pdf"; // 日本語フォントの登録
import { addressParts } from "@/lib/address-break";
import { fillSections, type Template } from "@/lib/esign-templates";
import type { Fields } from "@/lib/esign-fields";

// 条文は幅いっぱいで折り返す(softWrap は表の欄向けで、括弧の手前で早めに改行するため使わない)
function wrap(text: string, maxEm: number) {
  return text.split("\n").map((line) => {
    let out = "";
    let w = 0;
    for (const ch of line) {
      const cw = ch.charCodeAt(0) <= 0x7f ? 0.55 : 1;
      if (w + cw > maxEm && !"）)」】、。・".includes(ch)) { out += "\n"; w = 0; }
      out += ch;
      w += cw;
    }
    return out;
  }).join("\n");
}

// 記名欄(住所・社名)は、区切りのよい位置で折り返す
function wrapParts(text: string, maxEm: number) {
  const em = (t: string) => [...t].reduce((n, ch) => n + (ch.charCodeAt(0) <= 0x7f ? 0.55 : 1), 0);
  return text.split("\n").map((line) => {
    const out = [""];
    for (const part of addressParts(line)) {
      const last = out[out.length - 1];
      if (em(last + part) <= maxEm) out[out.length - 1] = last + part;
      else if (!last) out[out.length - 1] = wrap(part, maxEm);
      else out.push(em(part) <= maxEm ? part : wrap(part, maxEm));
    }
    return out.join("\n");
  }).join("\n");
}

const s = StyleSheet.create({
  page: { fontFamily: "NotoSerifJP", fontSize: 10, paddingVertical: 48, paddingHorizontal: 48, color: "#111", lineHeight: 1.6 },
  title: { fontSize: 15, textAlign: "center", marginBottom: 18 },
  head: { fontSize: 10.5, marginTop: 10 },
  abs: { position: "absolute" },
});

const OWN_TOP_B = 300; // 自社が乙のときの記名欄の高さ

// 署名・押印の欄は最後のページの決まった位置に置く(A4: 595×842)
const at = (page: number, x: number, y: number) => ({ page, x: x / 595, y: y / 842 });

export async function renderTemplate(t: Template, values: Record<string, string>, own: string, partner: string, partnerAddress?: string, partnerRep?: string) {
  // partnerAddress があれば、署名なし(押印だけ)の形にする
  const [a, b] = t.parties;
  const sealOnly = partnerAddress !== undefined;
  const ownIsB = values.ownSide === "乙";
  // 裁判所はいつも自社側の所在地にする(自社が乙なら「乙の本店所在地」)
  if (ownIsB && values.court) values = { ...values, court: values.court.replace("甲の本店所在地", "乙の本店所在地") };
  const [nameA, nameB] = ownIsB ? [partner, own] : [own, partner];
  const partnerLines = [`${ownIsB ? "甲" : "乙"}(${ownIsB ? a : b})`, partnerAddress, partner, partnerRep].filter(Boolean).join("\n");
  const partnerTop = ownIsB ? 150 : sealOnly ? 270 : 330;
  const buf = await renderToBuffer(
    <Document>
      <Page size="A4" style={s.page}>
        <Text style={s.title}>{wrap(t.title, 30)}</Text>
        <Text>{wrap(`${nameA}(以下「甲」という)と${nameB}(以下「乙」という)は、次のとおり契約を締結する。`, 46)}</Text>
        {fillSections(t, values).map(([h, body], i) => (
          <View key={h} wrap={false}>
            <Text style={s.head}>第{i + 1}条（{h}）</Text>
            <Text>{wrap(body, 46)}</Text>
          </View>
        ))}
      </Page>
      <Page size="A4" style={s.page}>
        <Text>本契約の締結を証するため、本書の電子データを作成し、甲乙が記名押印{sealOnly ? "" : "又は署名"}する。</Text>
        <Text style={[s.abs, { left: 48, top: ownIsB ? OWN_TOP_B : 180 }]}>{wrap(`${ownIsB ? "乙" : "甲"}(${ownIsB ? b : a})\n${own}`, 34)}</Text>
        <Text style={[s.abs, { left: 48, top: partnerTop }]}>{wrapParts(partnerLines, 34)}</Text>
        {!sealOnly && <Text style={[s.abs, { left: 130, top: 405 }]}>署名</Text>}
      </Page>
    </Document>,
  );
  const { PDFDocument } = await import("pdf-lib");
  const last = (await PDFDocument.load(buf)).getPageCount() - 1;
  const fields: Fields = { ownSeal: at(last, 440, ownIsB ? OWN_TOP_B : 180), partnerSign: at(last, 165, 390), partnerSeal: at(last, 440, ownIsB ? 160 : 330) };
  return { pdf: new Uint8Array(buf), fields };
}

// 承認のときに、甲の記名欄の下へ自社の住所などを書き足す(相手が署名した本文は変えない)
export async function renderOwnBlock(pdf: Uint8Array, pageIndex: number, own: { postalCode: string; address: string; phone: string; representative: string }, ownSide?: string) {
  const lines = [`〒${own.postalCode} ${own.address}`, `電話 ${own.phone}`, own.representative].filter(Boolean).join("\n");
  const block = await renderToBuffer(
    <Document>
      <Page size="A4" style={s.page}>
        <Text style={[s.abs, { left: 48, top: ownSide === "乙" ? OWN_TOP_B + 34 : 214, fontSize: 8.5, lineHeight: 1.4 }]}>{wrapParts(lines, 40)}</Text>
      </Page>
    </Document>,
  );
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.load(pdf);
  const [overlay] = await doc.embedPdf(block);
  doc.getPages()[pageIndex].drawPage(overlay);
  return new Uint8Array(await doc.save());
}
