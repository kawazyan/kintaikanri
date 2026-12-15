"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Bot, ChevronLeft, ChevronRight, FolderOpen, MessageCircle, Send, X } from "lucide-react";
import { usePathname } from "next/navigation";

type Audience = "staff" | "client";
type Item = {
  id: string;
  title: string;
  keywords: string[];
  answer: string;
  category: string;
};

type ChatMessage = {
  id: number;
  from: "bot" | "user";
  text: string;
};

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

// ---- LINEのトーク画面風の部品 ----
// 選んだカテゴリは「自分の発言(緑)」、案内・FAQ一覧・回答は「BOTの発言(白)」として並べる。
function Avatar() {
  return (
    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#14283b] shadow-sm ring-1 ring-black/5">
      <Bot size={19} />
    </div>
  );
}

function BotRow({ children, first = true, wide = false }: { children: ReactNode; first?: boolean; wide?: boolean }) {
  return (
    <div className="flex items-start gap-2">
      {first ? <Avatar /> : <div className="w-9 shrink-0" />}
      <div className={`min-w-0 ${wide ? "flex-1" : "max-w-[82%]"}`}>{children}</div>
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[78%] rounded-[18px] bg-[#86e16b] px-3.5 py-2.5 text-[14.5px] leading-relaxed text-[#111] shadow-sm">
        {text}
      </div>
    </div>
  );
}

const botBubble = "relative rounded-[18px] bg-white px-3.5 py-2.5 text-[14.5px] leading-relaxed text-[#111] shadow-sm";
const chip =
  "shrink-0 rounded-full border border-white/70 bg-white/85 px-3.5 py-1.5 text-xs font-bold text-[#2b3a55] shadow-sm transition active:scale-95";

export function FixedSupportBot({ faqs }: { faqs: BotFaqData[] }) {
  const pathname = usePathname();
  const audience = audienceFromPath(pathname);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // 選択中のカテゴリ階層。FAQのカテゴリは「販売サポート / auについて / 料金プラン」の
  // ように " / " 区切りで階層を表しているため、上位から順に辿れるようにする。
  const [path, setPath] = useState<string[]>([]);
  const nextId = useRef(0);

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

  // LINEのように、最新のやり取り(選択肢カードや回答)の頭が見える位置まで自動でスクロールする。
  const scrollRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<HTMLDivElement>(null);
  const pathKey = currentPath.join("/");
  useEffect(() => {
    const box = scrollRef.current;
    const el = focusRef.current;
    if (box && el) box.scrollTop = Math.max(0, el.offsetTop - 12);
  }, [open, pathKey, messages.length]);

  if (!audience) return null;

  const ask = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const userId = nextId.current++;
    const botId = nextId.current++;
    setMessages((current) => [
      ...current,
      { id: userId, from: "user", text: trimmed },
      { id: botId, from: "bot", text: findAnswer(trimmed, items, audience) },
    ]);
    setInput("");
  };

  // 回答画面から一段階だけ戻る(選んでいたカテゴリのトピック一覧へ)。
  const goBack = () => setMessages([]);
  // トピック一覧からさらに一段階戻って、カテゴリ選択からやり直す。
  const goUp = () => setPath(currentPath.slice(0, -1));

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    ask(input);
  };

  return (
    <>
      {open && (
        <div className={`fixed ${audience === "staff" ? "bottom-[94px]" : "bottom-20"} left-3 right-3 z-[80] flex max-h-[80dvh] flex-col overflow-hidden rounded-[22px] bg-[#8cabd9] text-[#111] shadow-[0_24px_70px_rgba(0,0,0,.35)] sm:left-auto sm:w-[400px]`}>
          {/* ヘッダー(トーク画面の上部) */}
          <div className="flex items-center gap-1 bg-[#8cabd9] px-2 py-2.5 text-[#1b2433]">
            <button
              type="button"
              onClick={messages.length > 0 ? goBack : currentPath.length > 0 ? goUp : () => setOpen(false)}
              className="grid h-9 w-9 place-items-center rounded-full active:bg-black/5"
              aria-label="戻る"
            >
              <ChevronLeft size={24} />
            </button>
            <div className="min-w-0 flex-1 truncate text-[16px] font-black">{title}</div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="grid h-9 w-9 place-items-center rounded-full active:bg-black/5"
              aria-label="チャットを閉じる"
            >
              <X size={21} />
            </button>
          </div>

          <div ref={scrollRef} className="relative flex-1 space-y-3 overflow-y-auto px-3 pb-4 pt-2">
            <BotRow>
              <div className={botBubble}>{intro}</div>
            </BotRow>

            {currentPath.map((seg, i) => (
              <UserBubble key={i} text={seg} />
            ))}

            {messages.length === 0 ? (
              <div ref={focusRef} className="space-y-3">
                <BotRow wide>
                  <div className="overflow-hidden rounded-[18px] bg-white shadow-sm">
                    <div className="border-b border-black/[.06] px-3.5 py-2.5 text-[13px] font-bold text-[#555]">
                      {currentCategory ? `「${currentPath[currentPath.length - 1]}」から選んでください` : "カテゴリを選んでください"}
                    </div>
                    {childCategories.map(({ name, count }) => (
                      <button
                        type="button"
                        key={name}
                        onClick={() => setPath([...currentPath, name])}
                        className="flex w-full items-center gap-2.5 border-b border-black/[.06] px-3.5 py-3 text-left last:border-b-0 active:bg-black/[.03]"
                      >
                        <FolderOpen size={17} className="shrink-0 text-[#3d6fb6]" />
                        <span className="flex-1 text-[14px] font-bold text-[#1f2937]">{name}</span>
                        <span className="text-[11px] text-[#999]">{count}件</span>
                        <ChevronRight size={15} className="text-[#bbb]" />
                      </button>
                    ))}
                    {topicGroups.map((group) => (
                      <div key={group.heading || currentCategory}>
                        {group.heading && (
                          <div className="bg-[#f4f6f9] px-3.5 py-1.5 text-[11px] font-black text-[#6b7a90]">{group.heading}</div>
                        )}
                        {group.topics.map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            onClick={() => ask(item.title)}
                            className="flex w-full items-center gap-2.5 border-b border-black/[.06] px-3.5 py-3 text-left active:bg-black/[.03]"
                          >
                            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#e8f0fb] text-[10px] font-black text-[#3d6fb6]">Q</span>
                            <span className="flex-1 text-[14px] font-medium text-[#1f2937]">{item.title}</span>
                            <ChevronRight size={15} className="text-[#bbb]" />
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </BotRow>
                {currentCategory !== null && (
                  <div className="flex gap-2 pl-11">
                    <button type="button" onClick={goUp} className={chip}>
                      ← {currentPath.length > 1 ? "ひとつ前へ" : "最初のカテゴリへ"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {messages.map((message, idx) =>
                  message.from === "user" ? (
                    <UserBubble key={message.id} text={message.text} />
                  ) : (
                    <div key={message.id} ref={idx === messages.length - 1 ? focusRef : undefined}>
                    <BotRow first={messages[idx - 1]?.from !== "bot"}>
                      <div className={`${botBubble} space-y-2.5`}>
                        {message.text.split(/\n\s*\n/).map((para, i) => (
                          <p key={i} className="whitespace-pre-line [overflow-wrap:anywhere]">{para}</p>
                        ))}
                      </div>
                    </BotRow>
                    </div>
                  )
                )}
                <div className="flex gap-2 pl-11">
                  <button type="button" onClick={goBack} className={chip}>
                    ← 質問の一覧へ戻る
                  </button>
                </div>
              </>
            )}
          </div>

          {/* 入力欄(トーク画面の下部) */}
          <form onSubmit={onSubmit} className="flex items-center gap-2 bg-white px-3 py-2.5">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="キーワードで質問"
              className="h-10 min-w-0 flex-1 rounded-full border-0 bg-[#f1f2f4] px-4 text-[14px] text-[#111] outline-none placeholder:text-[#9aa1ab]"
            />
            <button
              type="submit"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#86e16b] text-[#14361a]"
              aria-label="質問を送信"
            >
              <Send size={18} />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`fixed right-4 z-[79] grid h-14 w-14 place-items-center rounded-full border shadow-[0_10px_28px_rgba(0,0,0,.30)] transition active:scale-95 ${
          audience === "staff"
            ? "bottom-[88px] border-[#e88a6b]/40 bg-[linear-gradient(145deg,#5b1c17,#230b0b)] text-[#ffe4d8] shadow-[0_0_24px_rgba(220,80,70,.22)]"
            : "bottom-4 border-slate-200 bg-[#14283b] text-white"
        }`}
        aria-label="サポートBOTを開く"
      >
        {open ? <X size={24} /> : <MessageCircle size={25} />}
      </button>
    </>
  );
}
