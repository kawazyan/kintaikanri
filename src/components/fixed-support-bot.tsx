"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Folder, MessageCircle, Send, X } from "lucide-react";
import { usePathname } from "next/navigation";

type Audience = "staff" | "client";
type Item = {
  id: string;
  title: string;
  keywords: string[];
  answer: string;
  category: string;
};

// 会話の履歴。menu はその時点のカテゴリ階層を案内したBOTの吹き出し。
type ChatMessage =
  | { id: number; from: "user"; text: string }
  | { id: number; from: "bot"; text: string }
  | { id: number; from: "menu"; path: string[] };

// スタッフ向け/取引先向けのFAQ本体は 管理画面 → BOT管理 → FAQ管理 で
// 編集する(prisma の BotFaq テーブル)。ここではDBから受け取った内容を
// 既存の Item 形状に変換するだけ。雑談的な定型あいさつ(SMALL_TALK)は
// FAQ一覧のトピックボタンとしては表示しない従来仕様のため、引き続き
// ここに残す。
export type BotFaqData = {
  id: string;
  audience: "STAFF" | "CLIENT";
  category: string;
  question: string;
  answer: string;
  keywords: string | null;
};

function toItem(faq: BotFaqData): Item {
  const extraKeywords = faq.keywords
    ? faq.keywords.split(",").map((k) => k.trim()).filter(Boolean)
    : [];
  return {
    id: faq.id,
    title: faq.question,
    category: faq.category,
    answer: faq.answer,
    // 質問文自体も検索キーワードに含めるので、追加キーワードを未入力
    // のままでも質問文で普通に一致する。
    keywords: [faq.question, ...extraKeywords],
  };
}

// 表示用の見出しだけを導出する。FAQのカテゴリ・質問・回答・キーワードは変更しない。
function salesTopicGroup(item: Item): string {
  const text = [item.title, ...item.keywords].join(" ");
  if (/MNP|乗り換え|転出|転入|予約番号/i.test(text)) return "乗り換え・MNP";
  if (/料金|プラン|割引|ギガ|GB|データ量/i.test(text)) return "料金・プラン";
  if (/機種|端末|iPhone|Android|Pixel|eSIM|SIM|設定/i.test(text)) return "端末・設定";
  return "その他の販売サポート";
}

const SMALL_TALK: Array<{ keywords: string[]; answer: string }> = [
  { keywords: ["おはよう", "おはよ"], answer: "おはようございます。今日もよろしくお願いします。" },
  { keywords: ["こんにちは", "こんちは"], answer: "こんにちは。何か確認したいことはありますか？" },
  { keywords: ["こんばんは"], answer: "こんばんは。お疲れさまです。" },
  { keywords: ["ありがとう", "ありがと", "助かった"], answer: "どういたしまして。ほかにもあれば聞いてください。" },
  { keywords: ["疲れた", "つかれた"], answer: "お疲れさまです。必要な確認があればこちらからどうぞ。" },
  { keywords: ["おつかれ", "お疲れ"], answer: "お疲れさまです。今日もありがとうございました。" },
];

function audienceFromPath(pathname: string): Audience | null {
  if (pathname.startsWith("/client")) return "client";
  if (
    pathname.startsWith("/clock") ||
    pathname.startsWith("/menu") ||
    pathname.startsWith("/history") ||
    pathname.startsWith("/shift") ||
    pathname.startsWith("/payment") ||
    pathname.startsWith("/expenses") ||
    pathname.startsWith("/my-room") ||
    pathname.startsWith("/notices") ||
    pathname.startsWith("/titles") ||
    pathname.startsWith("/town")
  ) {
    return "staff";
  }
  return null;
}

function findAnswer(input: string, items: Item[], audience: Audience) {
  const q = input.trim().toLowerCase();
  if (!q) return "質問を入力してください。";

  const smallTalk = SMALL_TALK.find((entry) =>
    entry.keywords.some((keyword) => q.includes(keyword.toLowerCase())),
  );
  if (smallTalk) return smallTalk.answer;

  const scored = items
    .map((item) => ({
      item,
      score: item.keywords.reduce(
        (sum, keyword) => sum + (q.includes(keyword.toLowerCase()) ? keyword.length : 0),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);

  if (scored[0]?.score > 0) return scored[0].item.answer;

  return audience === "staff"
    ? "この内容はまだBOTに登録されていません。最新情報や個別条件が関係する場合は、各キャリア公式サイトまたは普段使用している検索・AIサービスで確認してください。必要なら管理者へ確認してください。"
    : "この内容はまだBOTに登録されていません。個別のご依頼・契約条件に関する内容は、K.J担当者へお問い合わせください。";
}

// 色の組み合わせ。dark=スタッフ画面（今の黒×赤）、light=明るいチャット画面。
const THEMES = {
  dark: {
    panel: "border-white/15 bg-[#08111a] text-white",
    header: "border-b border-white/10 bg-[linear-gradient(135deg,#14283a,#090f16)] text-white",
    area: "bg-[#0b141e]",
    avatar: "border-white/15 bg-[#1d2c3b] text-[#ffe4d8]",
    botBubble: "bg-[#1e2a36] text-slate-100",
    userBubble: "bg-[#c8372d] text-white",
    card: "border-white/10 bg-[#141f2b]",
    cardHead: "border-white/10 text-slate-300",
    row: "border-white/10 text-slate-100 active:bg-white/[.06]",
    count: "bg-white/[.10] text-slate-300",
    q: "bg-[#e6392f] text-white",
    link: "text-sky-300 underline underline-offset-2",
    folder: "text-sky-300",
    group: "text-amber-300",
    chip: "border-white/25 bg-[#1e2a36] text-white",
    form: "border-white/10 bg-[#050b11]",
    inputWrap: "border-white/15 bg-white/[.07]",
    input: "text-white placeholder:text-slate-400",
    send: "bg-[#e6392f] text-white",
    fab: "border-[#e88a6b]/40 bg-[linear-gradient(145deg,#5b1c17,#230b0b)] text-[#ffe4d8] shadow-[0_0_24px_rgba(220,80,70,.22)]",
  },
  // LINEのトーク画面風(青灰色の背景・BOTは白い吹き出し・自分は緑の吹き出し)。
  light: {
    panel: "border-white/40 bg-[#8cabd9] text-[#111]",
    header: "bg-[#8cabd9] text-[#1b2433]",
    area: "bg-[#8cabd9]",
    avatar: "border-white bg-white text-[#14283b] shadow-sm",
    botBubble: "bg-white text-[#111] shadow-sm",
    userBubble: "bg-[#86e16b] text-[#111] shadow-sm",
    card: "border-transparent bg-white shadow-sm",
    cardHead: "border-black/[.06] text-[#555]",
    row: "border-black/[.06] text-[#1f2937] active:bg-black/[.03]",
    count: "text-[#999]",
    q: "bg-[#e8f0fb] text-[#3d6fb6]",
    link: "text-[#0b5cad] underline underline-offset-2",
    folder: "text-[#3d6fb6]",
    group: "bg-[#f4f6f9] text-[#6b7a90]",
    chip: "border-white/70 bg-white/85 text-[#2b3a55] shadow-sm",
    form: "border-transparent bg-white",
    inputWrap: "border-transparent bg-[#f1f2f4]",
    input: "text-[#111] placeholder:text-[#9aa1ab]",
    send: "bg-[#86e16b] text-[#14361a]",
    fab: "border-slate-200 bg-[#14283b] text-white",
  },
} as const;

// スタッフ画面のBOTの色(dark=今の黒×赤 / light=明るい画面)。取引先向けはいつも light。
const STAFF_THEME: keyof typeof THEMES = "light";

// 回答の中の URL をタップで開けるリンクにする(文章はそのまま)。
// 全角の括弧・句読点・空白は URL に含めない。
const URL_PATTERN = /https?:\/\/[^\s\u3000-\u303f\uff01-\uff0f\uff1a-\uff20「」『』（）]+/g;

function linkify(text: string, linkClass: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0;
    if (start > last) parts.push(text.slice(last, start));
    parts.push(
      <a key={start} href={match[0]} target="_blank" rel="noopener noreferrer" className={linkClass}>
        {match[0]}
      </a>
    );
    last = start + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function BotAvatar({ className }: { className: string }) {
  return (
    <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border ${className}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4v3" />
        <circle cx="12" cy="3" r="1" fill="currentColor" stroke="none" />
        <rect x="4" y="7" width="16" height="13" rx="4" />
        <circle cx="9" cy="13" r="1" fill="currentColor" stroke="none" />
        <circle cx="15" cy="13" r="1" fill="currentColor" stroke="none" />
        <path d="M10 17h4" />
      </svg>
    </div>
  );
}

export function FixedSupportBot({ faqs }: { faqs: BotFaqData[] }) {
  const pathname = usePathname();
  const audience = audienceFromPath(pathname);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // 選択中のカテゴリ階層。FAQのカテゴリは「販売サポート / auについて / 料金プラン」の
  // ように " / " 区切りで階層を表しているため、上位から順に辿れるようにする。
  const [path, setPath] = useState<string[]>([]);
  // 最後に回答を表示したところなら true(一覧ではなく「戻る」ボタンだけを出す)。
  const [answered, setAnswered] = useState(false);
  const nextId = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  const items = useMemo(
    () =>
      faqs
        .filter((f) => f.audience === (audience === "client" ? "CLIENT" : "STAFF"))
        .map(toItem),
    [faqs, audience]
  );
  const title = audience === "client" ? "K.J ご案内BOT" : "K.J サポートBOT";
  const intro =
    audience === "client"
      ? "稼働依頼・勤怠・請求についてご案内します。まずはカテゴリを選んでください。"
      : "勤怠・支払・販売サポートについて登録済み情報から回答します。まずはカテゴリを選んでください。";

  const itemSegments = useMemo(
    () =>
      items.map((item) => ({
        item,
        segs: item.category.split("/").map((s) => s.trim()).filter(Boolean),
      })),
    [items]
  );

  // ページ遷移で audience が切り替わった場合など、選択中の階層が
  // 今の一覧に存在しなければカテゴリ選択からやり直させる。
  const currentPath = useMemo(
    () =>
      path.length > 0 &&
      itemSegments.some(({ segs }) => segs.length >= path.length && path.every((s, i) => segs[i] === s))
        ? path
        : [],
    [itemSegments, path]
  );
  const currentCategory = currentPath.length > 0 ? currentPath.join(" / ") : null;

  // いまの階層の1つ下のカテゴリ(配下のFAQ件数つき)。
  const childCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { segs } of itemSegments) {
      if (segs.length > currentPath.length && currentPath.every((s, i) => segs[i] === s)) {
        const name = segs[currentPath.length];
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
    return Array.from(counts, ([name, count]) => ({ name, count }));
  }, [itemSegments, currentPath]);

  // いまの階層そのものに属するFAQ。
  const topicsInCategory = useMemo(
    () =>
      currentPath.length > 0
        ? itemSegments
            .filter(({ segs }) => segs.length === currentPath.length && currentPath.every((s, i) => segs[i] === s))
            .map(({ item }) => item)
        : [],
    [itemSegments, currentPath]
  );
  const topicGroups = useMemo(() => {
    if (currentCategory !== "販売サポート") return [{ heading: "", topics: topicsInCategory }];
    const headings = ["乗り換え・MNP", "料金・プラン", "端末・設定", "その他の販売サポート"];
    return headings
      .map((heading) => ({ heading, topics: topicsInCategory.filter((item) => salesTopicGroup(item) === heading) }))
      .filter((group) => group.topics.length > 0);
  }, [currentCategory, topicsInCategory]);

  // 新しい吹き出しが増えたら、最後に押した内容(自分の吹き出し)が上に来るようにスクロールする。
  // 長い一覧や回答の先頭が見えるよう、いちばん下ではなく先頭にそろえる。
  useEffect(() => {
    if (!open) return;
    anchorRef.current?.scrollIntoView({ block: "start" });
  }, [messages.length, open]);

  if (!audience) return null;
  const t = THEMES[audience === "client" ? "light" : STAFF_THEME];

  const push = (...entries: Array<Omit<ChatMessage, "id"> & Record<string, unknown>>) =>
    setMessages((current) => [
      ...current,
      ...entries.map((entry) => ({ ...entry, id: nextId.current++ }) as ChatMessage),
    ]);

  // 一覧で押した質問は、その質問の回答をそのまま出す(同じ題名の質問が別のキャリアにもあるため、
  // 題名で検索すると別の回答が出てしまう)。入力欄からの質問はキーワードで探す。
  const ask = (text: string, answer?: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    push({ from: "user", text: trimmed }, { from: "bot", text: answer ?? findAnswer(trimmed, items, audience) });
    setAnswered(true);
    setInput("");
  };

  const choose = (name: string) => {
    const next = [...currentPath, name];
    push({ from: "user", text: name }, { from: "menu", path: next });
    setPath(next);
    setAnswered(false);
  };

  // 回答のあと、選んでいたカテゴリのトピック一覧へ戻る。
  const goBack = (label: string) => {
    push({ from: "user", text: label }, { from: "menu", path: currentPath });
    setAnswered(false);
  };
  // トピック一覧からさらに一段階戻る。
  const goUp = (label: string) => {
    const next = currentPath.slice(0, -1);
    push({ from: "user", text: label }, { from: "menu", path: next });
    setPath(next);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    ask(input);
  };

  const lastUserIndex = messages.map((m) => m.from).lastIndexOf("user");
  const menuText = (p: string[]) => (p.length > 0 ? `「${p[p.length - 1]}」から選んでください` : intro);

  const bubbleBase = "whitespace-pre-line break-words [overflow-wrap:anywhere] rounded-[18px] px-3.5 py-2.5 text-[15px] font-normal leading-relaxed";

  // 同じBOTの続きの吹き出しはアイコンを出さない(チャットアプリと同じ見え方)。
  const botRow = (key: string | number, children: ReactNode, avatar = true) => (
    <div key={key} className="flex items-start gap-2">
      {avatar ? <BotAvatar className={t.avatar} /> : <div className="w-9 shrink-0" />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );

  const backLabel = answered
    ? currentPath.length > 0 ? "トピック一覧へ戻る" : "カテゴリ一覧へ戻る"
    : currentPath.length > 1 ? "ひとつ前へ戻る" : "カテゴリ一覧へ戻る";

  const backChip = (
    <div className="flex flex-wrap gap-2 pl-11">
      <button
        type="button"
        onClick={() => (answered ? goBack(backLabel) : goUp(backLabel))}
        className={`flex h-9 items-center gap-1 rounded-full border px-3.5 text-[13px] font-bold transition active:scale-[.97] ${t.chip}`}
      >
        <ArrowLeft size={14} />
        {backLabel}
      </button>
    </div>
  );

  return (
    <>
      {open && (
        <div
          className={`fixed z-[80] flex h-[80dvh] flex-col overflow-hidden rounded-[24px] border shadow-[0_24px_70px_rgba(0,0,0,.35)] right-3 left-3 sm:left-auto sm:w-[390px] ${
            audience === "staff" ? "bottom-[94px]" : "bottom-20"
          } ${t.panel}`}
        >
          <div className={`flex shrink-0 items-center gap-1 px-2 py-2 ${t.header}`}>
            <button
              type="button"
              onClick={() =>
                answered ? goBack(backLabel) : currentPath.length > 0 ? goUp(backLabel) : setOpen(false)
              }
              className="grid h-11 w-11 place-items-center rounded-full active:bg-black/5"
              aria-label="戻る"
            >
              <ChevronLeft size={24} />
            </button>
            <div className="min-w-0 flex-1 truncate text-[17px] font-black">{title}</div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="grid h-11 w-11 place-items-center rounded-full active:bg-black/5"
              aria-label="チャットを閉じる"
            >
              <X size={21} />
            </button>
          </div>

          <div ref={scrollRef} className={`min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4 ${t.area}`}>
            {botRow("intro", <div className={`${bubbleBase} inline-block max-w-[92%] ${t.botBubble}`}>{intro}</div>)}

            {messages.map((message, index) => {
              const anchor = index === lastUserIndex ? anchorRef : undefined;
              if (message.from === "user") {
                return (
                  <div key={message.id} ref={anchor} className="flex scroll-mt-3 justify-end">
                    <div className={`${bubbleBase} max-w-[78%] ${t.userBubble}`}>{message.text}</div>
                  </div>
                );
              }
              const text = message.from === "menu" ? menuText(message.path) : message.text;
              return botRow(
                message.id,
                <div className={`${bubbleBase} inline-block max-w-[92%] ${t.botBubble}`}>
                  {message.from === "bot"
                    ? text.split(/\n\s*\n/).map((para, i) => (
                        <p key={i} className={i > 0 ? "mt-2.5" : ""}>
                          {linkify(para, t.link)}
                        </p>
                      ))
                    : text}
                </div>
              );
            })}

            {!answered && currentPath.length > 0 && backChip}

            {/* いま選べる項目。BOTの吹き出しにつながるカードとして出す。 */}
            {!answered && (childCategories.length > 0 || topicGroups.some((g) => g.topics.length > 0)) &&
              botRow(
                "choices",
                <div className={`overflow-hidden rounded-[18px] border ${t.card}`}>
                  {childCategories.map(({ name, count }) => (
                    <button
                      type="button"
                      key={name}
                      onClick={() => choose(name)}
                      className={`flex min-h-[52px] w-full items-center gap-2.5 border-b px-3.5 py-3 text-left text-[15px] font-bold last:border-b-0 ${t.row}`}
                    >
                      <Folder size={18} className={`shrink-0 ${t.folder}`} />
                      <span className="flex-1">{name}</span>
                      <span className={`shrink-0 text-[12px] ${t.count}`}>{count}件</span>
                      <ChevronRight size={16} className="shrink-0 opacity-40" />
                    </button>
                  ))}
                  {topicGroups.map((group) => (
                    <div key={group.heading || currentCategory}>
                      {group.heading && (
                        <div className={`border-b px-3.5 py-1.5 text-[12px] font-black tracking-wide ${t.cardHead} ${t.group}`}>
                          {group.heading}
                        </div>
                      )}
                      {group.topics.map((item) => (
                        <button
                          type="button"
                          key={item.id}
                          onClick={() => ask(item.title, item.answer)}
                          className={`flex min-h-[52px] w-full items-center gap-2.5 border-b px-3.5 py-3 text-left text-[15px] font-medium leading-6 ${t.row}`}
                        >
                          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-black ${t.q}`}>Q</span>
                          <span className="flex-1">{item.title}</span>
                          <ChevronRight size={16} className="shrink-0 opacity-40" />
                        </button>
                      ))}
                    </div>
                  ))}
                </div>,
                false
              )}

            {answered && backChip}
          </div>

          <form onSubmit={onSubmit} className={`flex shrink-0 items-center gap-2 border-t px-3 py-2.5 ${t.form}`}>
            <div className={`flex min-w-0 flex-1 items-center rounded-full border px-4 ${t.inputWrap}`}>
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="キーワードで質問"
                className={`h-11 min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none ${t.input}`}
              />
            </div>
            <button
              type="submit"
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${t.send}`}
              aria-label="質問を送信"
            >
              <Send size={19} />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`fixed right-4 z-[79] grid h-14 w-14 place-items-center rounded-full border shadow-[0_10px_28px_rgba(0,0,0,.30)] transition active:scale-95 ${
          open ? "invisible" : ""
        } ${audience === "staff" ? "bottom-[88px]" : "bottom-4"} ${t.fab}`}
        aria-label="サポートBOTを開く"
      >
        {open ? <X size={24} /> : <MessageCircle size={25} />}
      </button>
    </>
  );
}
