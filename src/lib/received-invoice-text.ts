import path from "node:path";

// PDFに埋め込まれた文字を行ごとに取り出す(写真・スキャンには文字がないので空になる)。離れた文字の間はタブ。
export async function extractPdfText(data: Uint8Array): Promise<string> {
  // @ts-expect-error 型定義のないワーカー。先に読み込むとサーバー上でも動く
  await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const root = path.join(process.cwd(), "node_modules/pdfjs-dist");
  const task = getDocument({
    data: new Uint8Array(data), // Buffer のままだと読めないのでコピーして渡す
    cMapUrl: `${root}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${root}/standard_fonts/`,
  });
  try {
    const doc = await task.promise;
    const out: string[] = [];
    for (let p = 1; p <= Math.min(doc.numPages, 3); p++) {
      const content = await (await doc.getPage(p)).getTextContent();
      const rows: { y: number; items: { x: number; w: number; h: number; s: string }[] }[] = [];
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const [, , , , x, y] = item.transform;
        let row = rows.find((r) => Math.abs(r.y - y) < 3);
        if (!row) rows.push((row = { y, items: [] }));
        row.items.push({ x, w: item.width, h: item.height || 10, s: item.str });
      }
      for (const row of rows.sort((a, b) => b.y - a.y)) {
        let line = "";
        let end: number | null = null;
        for (const it of row.items.sort((a, b) => a.x - b.x)) {
          if (end !== null && it.x - end > it.h * 1.5) line += "\t";
          line += it.s;
          end = it.x + it.w;
        }
        out.push(line);
      }
    }
    return out.join("\n");
  } finally {
    await task.destroy();
  }
}
