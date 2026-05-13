import Link from "next/link";
import { BarChart3, FileText, Inbox, Settings } from "lucide-react";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: BarChart3 },
  { href: "/reviews", label: "Reviews", icon: Inbox },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings }
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-[#1F2933] px-5 py-6 text-white lg:flex">
        <Link href="/dashboard" className="mb-8 text-xl font-bold tracking-normal">
          ReviewRadar AI
        </Link>
        <nav className="space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
            >
              <item.icon aria-hidden className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto rounded-md bg-white/8 p-4 text-sm text-slate-200">
          <p className="font-semibold text-white">ReviewRadar workspace</p>
          <p className="mt-1 leading-5">Scrape reviews now. Connect PostgreSQL or Supabase later to persist history.</p>
        </div>
      </aside>
      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 px-4 py-4 backdrop-blur lg:hidden">
        <Link href="/dashboard" className="text-lg font-bold">
          ReviewRadar AI
        </Link>
      </header>
      <main className="lg:pl-64">{children}</main>
    </div>
  );
}
