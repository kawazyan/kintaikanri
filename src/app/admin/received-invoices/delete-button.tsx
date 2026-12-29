"use client";

export function DeleteButton() {
  return (
    <button
      type="submit"
      onClick={(e) => {
        if (!confirm("この請求書を削除しますか？ 元に戻せません。")) e.preventDefault();
      }}
      className="text-sm font-bold text-[#b91c1c] underline"
    >
      削除
    </button>
  );
}
