"use client";

import {
  Building2,
  Calendar,
  Clock,
  Contact,
  Home,
  KeyRound,
  LayoutDashboard,
  Megaphone,
  Menu,
  Package,
  Receipt,
  Search,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CrumbProvider, useCrumbLabels } from "@/components/shell/crumbs";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { UserMenu } from "@/components/shell/user-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ShellUser } from "@/lib/actor";
import { crumbTrail } from "@/lib/crumbs";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  permission?: ShellUser["permissions"][number];
};

type SearchHit = {
  id: string;
  kind: string;
  title: string;
  detail: string;
  href: string;
};

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Today",
    items: [
      { href: "/admin", label: "Today", icon: LayoutDashboard, exact: true },
      { href: "/admin/bookings", label: "Shoots", icon: Calendar },
      { href: "/admin/listings", label: "Listings", icon: Home },
      { href: "/admin/billing", label: "Billing", icon: Receipt },
      { href: "/admin/crm/leads", label: "Realtors", icon: Users },
    ],
  },
  {
    label: "More",
    items: [
      { href: "/admin/crm/brokerages", label: "Brokerages", icon: Building2 },
      { href: "/admin/clients", label: "Clients", icon: Contact, permission: "settings.manage" },
      { href: "/admin/crm/follow-ups", label: "Follow-ups", icon: Clock },
      { href: "/admin/bookings/availability", label: "Availability", icon: Calendar },
      { href: "/admin/marketing", label: "Marketing", icon: Megaphone },
      { href: "/admin/settings/catalog", label: "Catalog", icon: Package, permission: "settings.manage" },
      { href: "/admin/settings/staff", label: "Staff", icon: Users, permission: "users.manage" },
      { href: "/admin/settings/audit", label: "Audit", icon: Clock, permission: "audit.read" },
      { href: "/admin/settings/api-keys", label: "API keys", icon: KeyRound, permission: "settings.manage" },
    ],
  },
];

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  return (
    <CrumbProvider>
      <AdminFrame user={user}>{children}</AdminFrame>
    </CrumbProvider>
  );
}

function AdminFrame({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const crumbLabels = useCrumbLabels();
  const [open, setOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const items = useMemo(
    () =>
      NAV_GROUPS.flatMap((group) => group.items).filter(
        (item) => !item.permission || user.permissions.includes(item.permission),
      ),
    [user.permissions],
  );
  const groups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        label: group.label,
        items: group.items.filter((item) => !item.permission || user.permissions.includes(item.permission)),
      })).filter((group) => group.items.length > 0),
    [user.permissions],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((value) => {
          if (value) {
            setQuery("");
            setHits([]);
          }
          return !value;
        });
      }
      if (event.key === "Escape") {
        setCommandOpen(false);
        setQuery("");
        setHits([]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!commandOpen) return;
    const needle = query.trim();
    if (needle.length < 2) return;
    const handle = window.setTimeout(() => {
      setSearching(true);
      fetch(`/admin/api/search?q=${encodeURIComponent(needle)}`)
        .then((response) => (response.ok ? response.json() : { results: [] }))
        .then((body: { results?: SearchHit[] }) => setHits(body.results ?? []))
        .catch(() => setHits([]))
        .finally(() => setSearching(false));
    }, 200);
    return () => window.clearTimeout(handle);
  }, [commandOpen, query]);

  const crumbs = crumbTrail(pathname, crumbLabels);
  const onToday = pathname === "/admin";
  const onShoots = pathname.startsWith("/admin/bookings");
  const onListings = pathname.startsWith("/admin/listings");
  const onBilling = pathname.startsWith("/admin/billing");
  const onRealtors = pathname.startsWith("/admin/crm/leads");

  return (
    <div className="min-h-screen overflow-x-hidden bg-background">
      <div className="flex min-h-screen min-w-0">
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-white/10 bg-[#111111] px-3 py-4 text-[#f7f5f0] md:static md:translate-x-0",
            open ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <div className="flex items-center justify-between px-2">
            <Link href="/admin" className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-xl bg-white/10 text-sm font-semibold tracking-widest text-[#d4bc8c]">
                A
              </span>
              <span>
                <span className="block text-sm font-semibold leading-none tracking-[0.14em]">AMALFI</span>
                <span className="mt-1 block text-xs text-[#d4bc8c]">MEDIA</span>
              </span>
            </Link>
            <Button className="text-[#f7f5f0] hover:bg-white/10 md:hidden" variant="ghost" size="icon" aria-label="Close menu" onClick={() => setOpen(false)}>
              <X />
            </Button>
          </div>
          <nav className="mt-8 flex flex-1 flex-col gap-4 overflow-y-auto" aria-label="Admin">
            {groups.map((group) => (
              <div key={group.label}>
                <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wide text-[#bdb7ae]">{group.label}</p>
                <div className="flex flex-col gap-1">
                  {group.items.map((item) => {
                    const active = isActive(pathname, item.href, "exact" in item ? item.exact : false);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "flex h-12 items-center gap-3 rounded-xl px-3 text-sm text-[#bdb7ae] hover:bg-white/10 hover:text-white",
                          active && "bg-white/10 font-medium text-[#d4bc8c]",
                        )}
                      >
                        <Icon className="size-5" strokeWidth={1.75} />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
          <p className="px-3 pb-2 text-xs text-[#bdb7ae]">Orlando · Central Florida</p>
        </aside>
        {open ? (
          <button className="fixed inset-0 z-30 bg-black/40 md:hidden" aria-label="Close menu" onClick={() => setOpen(false)} />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-white/10 bg-[#111111] px-3 text-[#f7f5f0] md:px-6">
            <Button className="text-[#f7f5f0] hover:bg-white/10 md:hidden" variant="ghost" size="icon" aria-label="Open menu" onClick={() => setOpen(true)}>
              <Menu />
            </Button>
            <nav className="hidden min-w-0 flex-1 truncate text-sm text-[#bdb7ae] sm:block" aria-label="Breadcrumb">
              {crumbs.map((crumb, index) => (
                <span key={`${crumb.href}-${crumb.label}`}>
                  {index > 0 ? " / " : null}
                  {index === crumbs.length - 1 ? (
                    <span>{crumb.label}</span>
                  ) : (
                    <Link href={crumb.href} className="hover:text-white">
                      {crumb.label}
                    </Link>
                  )}
                </span>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-1">
              <Button type="button" variant="ghost" size="icon" className="text-[#f7f5f0] hover:bg-white/10 sm:w-auto sm:px-3" aria-label="Open search" onClick={() => { setQuery(""); setHits([]); setCommandOpen(true); }}>
                <Search />
                <span className="hidden sm:inline">Search</span>
              </Button>
              <ThemeToggle className="text-[#f7f5f0] hover:bg-white/10" />
              <UserMenu user={user} />
            </div>
          </header>
          <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-6 pb-28 md:px-6 md:py-8 md:pb-8">{children}</main>
        </div>
      </div>
      {commandOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-start bg-black/40 px-4 pt-[15vh]" onClick={() => { setCommandOpen(false); setQuery(""); setHits([]); }}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Find records"
            className="w-full max-w-lg rounded-lg border border-border bg-card p-2 shadow-[var(--shadow)]"
            onClick={(event) => event.stopPropagation()}
          >
            <label className="block px-1 pb-2">
              <span className="sr-only">Search realtors, listings, invoices, and orders</span>
              <Input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search address, realtor, invoice, or order"
                aria-label="Search query"
              />
            </label>
            {query.trim().length >= 2 ? (
              <div className="flex max-h-80 flex-col overflow-y-auto">
                {searching ? <p className="px-3 py-2 text-sm text-muted-foreground">Searching…</p> : null}
                {!searching && hits.length === 0 ? <p className="px-3 py-2 text-sm text-muted-foreground">No matching records.</p> : null}
                {hits.map((hit) => (
                  <Link
                    key={`${hit.kind}-${hit.id}`}
                    href={hit.href}
                    className="flex min-h-12 flex-col justify-center rounded-xl px-3 py-2 text-sm hover:bg-accent"
                    onClick={() => setCommandOpen(false)}
                  >
                    <span className="font-medium">{hit.title}</span>
                    <span className="text-muted-foreground">
                      {hit.kind} · {hit.detail}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <>
                <p className="px-3 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Go to</p>
                <div className="flex flex-col">
                  {items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="flex min-h-12 items-center rounded-xl px-3 text-sm hover:bg-accent"
                      onClick={() => setCommandOpen(false)}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid w-full grid-cols-5 border-t border-white/10 bg-[#111111] px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 text-[#bdb7ae] md:hidden" aria-label="Admin mobile">
        <Link href="/admin" className={cn("flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 text-[10px]", onToday && "text-[#d4bc8c]")} aria-current={onToday ? "page" : undefined}>
          <LayoutDashboard className="size-5" />
          Today
        </Link>
        <Link href="/admin/bookings" className={cn("flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 text-[10px]", onShoots && "text-[#d4bc8c]")} aria-current={onShoots ? "page" : undefined}>
          <Calendar className="size-5" />
          Shoots
        </Link>
        <Link href="/admin/listings" className={cn("flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 text-[10px]", onListings && "text-[#d4bc8c]")} aria-current={onListings ? "page" : undefined}>
          <Home className="size-5" />
          Listings
        </Link>
        <Link href="/admin/billing" className={cn("flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 text-[10px]", onBilling && "text-[#d4bc8c]")} aria-current={onBilling ? "page" : undefined}>
          <Receipt className="size-5" />
          Billing
        </Link>
        <Link href="/admin/crm/leads" className={cn("flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 text-[10px]", onRealtors && "text-[#d4bc8c]")} aria-current={onRealtors ? "page" : undefined}>
          <Users className="size-5" />
          Realtors
        </Link>
      </nav>
    </div>
  );
}
