import path from "path";
import { PDFDocument, degrees } from "pdf-lib";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { FIELD_INFO, type FieldKey, type Fields } from "@/lib/esign-fields";
import { softWrap } from "@/lib/soft-wrap";

Font.register({ family: "NotoSerifJP", src: path.join(process.cwd(), "src/assets/fonts/NotoSerifJP-Variable.ttf") });

// アップロードされた PDF / 写真(JPG・PNG)を、PDF にそろえて返す
export async function toPdf(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const head = Buffer.from(bytes.subarray(0, 4)).toString("latin1");
  if (head === "%PDF") {
    const doc = await PDFDocument.load(bytes); // 暗号化・破損はここでエラー
    if (doc.getPageCount() > 30) throw new Error("too many pages");
    return new Uint8Array(bytes);
  }
  const doc = await PDFDocument.create();
  const img = head.startsWith("\x89PNG") ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  const scale = Math.min(595 / img.width, 842 / img.height);
  const page = doc.addPage([595, 842]);
  page.drawImage(img, { x: (595 - img.width * scale) / 2, y: (842 - img.height * scale) / 2, width: img.width * scale, height: img.height * scale });
  return new Uint8Array(await doc.save());
}

// 印影・署名を指定位置に重ねる。ページの回転・切り抜き範囲も考慮する。
export async function stamp(pdf: Uint8Array, fields: Fields, images: Partial<Record<FieldKey, Uint8Array>>) {
  const doc = await PDFDocument.load(pdf);
  for (const key of Object.keys(images) as FieldKey[]) {
    const png = images[key];
    const f = fields[key];
    const page = doc.getPages()[f.page];
    if (!png || !page) continue;
    const img = await doc.embedPng(png);
    const box = page.getCropBox();
    const rot = ((page.getRotation().angle % 360) + 360) % 360;
    const side = rot === 90 || rot === 270;
    const vw = side ? box.height : box.width; // 画面で見えている向きの幅・高さ
    const vh = side ? box.width : box.height;
    const bw = FIELD_INFO[key].w * vw;
    const bh = FIELD_INFO[key].h * vh;
    const s = Math.min(bw / img.width, bh / img.height);
    const w = img.width * s;
    const h = img.height * s;
    const left = f.x * vw + (bw - w) / 2;
    const bottom = f.y * vh + (bh + h) / 2; // 上から測った画像の下端
    const [px, py] =
      rot === 90 ? [bottom, left] : rot === 180 ? [box.width - left, bottom] : rot === 270 ? [box.width - bottom, box.height - left] : [left, box.height - bottom];
    page.drawImage(img, { x: box.x + px, y: box.y + py, width: w, height: h, rotate: degrees(rot) });
  }
  return new Uint8Array(await doc.save());
}

const styles = StyleSheet.create({
  page: { fontFamily: "NotoSerifJP", fontSize: 10, padding: 48, color: "#111" },
  title: { fontSize: 16, marginBottom: 16 },
  row: { flexDirection: "row", borderBottom: "1 solid #ddd", paddingVertical: 6 },
  key: { width: 130, color: "#555" },
  value: { flex: 1 },
});

// 締結の記録(いつ・誰が・どのメールで確認したか)を最後のページに付ける
export async function appendRecord(pdf: Uint8Array, rows: [string, string][]) {
  const record = await renderToBuffer(
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>締結の記録</Text>
        {rows.map(([k, v]) => (
          <View key={k} style={styles.row}>
            <Text style={styles.key}>{k}</Text>
            <Text style={styles.value}>{softWrap(v, 30)}</Text>
          </View>
        ))}
      </Page>
    </Document>,
  );
  const doc = await PDFDocument.load(pdf);
  const extra = await PDFDocument.load(record);
  for (const p of await doc.copyPages(extra, extra.getPageIndices())) doc.addPage(p);
  return new Uint8Array(await doc.save());
}
