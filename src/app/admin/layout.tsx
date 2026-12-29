// デモは管理画面がログイン不要で cookies を読まないため、ビルド時にページを作らせない(常にアクセス時に表示する)。
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="admin-theme min-h-dvh">{children}</div>;
}
