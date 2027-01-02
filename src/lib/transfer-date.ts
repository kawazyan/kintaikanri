// 希望振込日は当日を選べない。最短は翌日(JST)。画面とサーバーの両方で使う。
export function earliestDesiredDate(now: Date = new Date()): string {
  return new Date(now.getTime() + (9 + 24) * 60 * 60 * 1000).toISOString().slice(0, 10);
}
