// 緯度経度 → 住所(OpenStreetMap の Nominatim。無料。利用規約により1秒に1回まで・アプリ名を名乗る)。
// 打刻1回につき1回だけ呼ぶ。失敗・時間切れのときは null(打刻そのものは止めない)。
export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=ja&zoom=18`;
    const res = await fetch(url, {
      headers: { "User-Agent": "kintai-attendance-demo/1.0" },
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { display_name?: string; address?: Record<string, string> };
    return formatJapaneseAddress(data.address) ?? data.display_name ?? null;
  } catch {
    return null;
  }
}

// Nominatim の住所の部品を、日本の住所の順(都道府県→市区町村→町名→番地)に並べる。
export function formatJapaneseAddress(a: Record<string, string> | undefined): string | null {
  if (!a) return null;
  const parts = [
    a.province ?? a.state,
    a.city ?? a.town ?? a.village ?? a.county,
    a.city_district ?? a.suburb,
    a.quarter ?? a.neighbourhood,
    a.road,
    a.house_number,
  ].filter((x): x is string => !!x);
  const uniq = parts.filter((x, i) => parts.indexOf(x) === i);
  const head = uniq.join("");
  const place = a.amenity ?? a.shop ?? a.building ?? a.railway;
  if (!head) return place ?? null;
  return place ? `${head}（${place}付近）` : head;
}

export function mapUrl(lat: number, lng: number) {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}
