"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  ArrowLeft,
  BadgeCheck,
  ChevronDown,
  Bell,
  Building2,
  LogOut,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  Wallet,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { useAuth } from "@/lib/auth-context";
import { fetchNotifications, reviewsResidency } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/i18n/I18nProvider";
import { storeHref, useStoreMode } from "@/lib/store-mode";
import { cn } from "@/lib/cn";

export function Header() {
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  // On small screens the search collapses to an icon; once opened, the field
  // takes the whole header row until it loses focus or is closed.
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [notificationCount, setNotificationCount] = useState(0);
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const storeMode = useStoreMode();
  const unreadCount = user ? notificationCount : 0;
  // TV store viewer accounts have no building community to search or list in.
  const isViewer = !!user && !user.buildingName;
  // Listings are scoped to the user's building, so search only makes sense
  // once signed in to a building community.
  const canSearch = !!user && !isViewer;
  // Building admins (and platform admins) review proofs of residency.
  const isReviewer = !!user && reviewsResidency(user);

  useEffect(() => {
    if (!user || storeMode) return;
    let active = true;
    fetchNotifications()
      .then((notifications) => {
        if (active)
          setNotificationCount(notifications.filter((n) => !n.read).length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, pathname, storeMode]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    router.push(query ? `/?q=${encodeURIComponent(query)}` : "/");
    setQuery("");
    closeSearch();
  }

  function openSearch() {
    setMobileOpen(false);
    // Render the field visible synchronously so focusing it still counts as
    // part of the tap; mobile browsers only raise the keyboard then.
    flushSync(() => setSearchOpen(true));
    searchInputRef.current?.focus();
  }

  function closeSearch() {
    setSearchOpen(false);
    searchInputRef.current?.blur();
  }

  async function handleLogout() {
    setMobileOpen(false);
    await logout();
    router.push("/");
  }

  if (storeMode) return <StoreModeHeader storeId={storeMode} />;
  // Until it's known whether this tab is confined to a store (server render
  // and hydration), show no links at all so a store viewer never gets one.
  if (storeMode === undefined) return <BareHeader />;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-cream/90 backdrop-blur supports-[backdrop-filter]:bg-cream/70">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 sm:gap-4 sm:px-6">
        <button
          className={cn(
            "rounded-md p-2 text-ink-600 hover:bg-cream-100 sm:hidden",
            searchOpen && "hidden",
          )}
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={t.header.toggleMenu}
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>

        <Link
          href="/"
          className={cn(
            "flex items-center gap-2 shrink-0",
            searchOpen && "max-sm:hidden",
          )}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white font-black text-lg">
            M
          </span>
          <span className="font-black text-lg tracking-tight text-ink hidden sm:inline">
            MyVizo
          </span>
        </Link>

        {user && (
          <span className="hidden lg:inline text-sm text-ink-400 border-l border-line pl-4">
            {user.buildingName
              ? t.header.buildingMarketplace(user.buildingName)
              : t.header.tvStoreAccount}
          </span>
        )}

        {canSearch && (
          <form
            onSubmit={handleSearch}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                setSearchOpen(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeSearch();
            }}
            className={cn(
              "ml-auto min-w-0 flex-1 items-center gap-2 sm:flex sm:max-w-md",
              searchOpen ? "flex" : "hidden",
            )}
          >
            <button
              type="button"
              className="shrink-0 rounded-full p-2 text-ink-600 hover:bg-cream-100 sm:hidden"
              // Keep the field focused so its blur doesn't close the search
              // (and shift the layout) before this click lands.
              onMouseDown={(e) => e.preventDefault()}
              onClick={closeSearch}
              aria-label={t.header.closeSearch}
            >
              <ArrowLeft size={20} />
            </button>
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400"
                size={16}
              />
              <input
                ref={searchInputRef}
                type="search"
                enterKeyHint="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.header.searchPlaceholder}
                className="w-full rounded-full border border-line-strong bg-paper py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-brand/60 focus:border-brand-500"
              />
            </div>
          </form>
        )}

        <div
          className={cn(
            "ml-auto flex shrink-0 items-center gap-1 sm:gap-2",
            canSearch && "max-sm:ml-auto sm:ml-0",
            searchOpen && "max-sm:hidden",
          )}
        >
          {user ? (
            <>
              {canSearch && (
                <button
                  type="button"
                  className="rounded-full p-2 text-ink-600 hover:bg-cream-100 sm:hidden"
                  onClick={openSearch}
                  aria-label={t.header.openSearch}
                >
                  <Search size={20} />
                </button>
              )}
              {user.isAdmin ? (
                <AdminMenu />
              ) : (
                isReviewer && (
                  // Hidden via a wrapper: Button always sets `inline-flex`,
                  // which would override a `hidden` class passed to it.
                  <div className="hidden sm:block">
                    <Button href="/verifications" variant="ghost" size="sm">
                      <BadgeCheck size={16} /> {t.header.verifications}
                    </Button>
                  </div>
                )
              )}
              {!isViewer && (
                <div className="hidden sm:block">
                  <Button href="/sell/new" size="sm">
                    <Plus size={16} /> {t.header.newListing}
                  </Button>
                </div>
              )}
              <Link
                href="/orders"
                className="relative rounded-full p-2 text-ink-600 hover:bg-cream-100"
                aria-label={t.header.notifications}
              >
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-danger text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
              <Link
                href="/orders"
                className="rounded-full p-2 text-ink-600 hover:bg-cream-100"
                aria-label={t.header.orders}
              >
                <ShoppingCart size={20} />
              </Link>
              <Link
                href="/wallet"
                className="rounded-full p-2 text-ink-600 hover:bg-cream-100"
                aria-label={t.header.wallet}
              >
                <Wallet size={20} />
              </Link>
              <Link href="/profile" aria-label={t.header.profile}>
                <Avatar name={user.name} size={34} />
              </Link>
              <button
                onClick={handleLogout}
                className="hidden sm:inline text-xs font-medium text-ink-400 hover:text-ink ml-1"
              >
                {t.header.signOut}
              </button>
            </>
          ) : (
            <>
              <Button href="/login" variant="ghost" size="sm">
                {t.header.signIn}
              </Button>
              <Button href="/register" size="sm">
                {t.header.join}
              </Button>
            </>
          )}
        </div>
      </div>

      {mobileOpen && (
        <div
          className="border-t border-line bg-cream px-4 py-3 sm:hidden"
          // Close the menu once any of its items is chosen.
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a, button"))
              setMobileOpen(false);
          }}
        >
          {user ? (
            <div className="flex flex-col gap-2">
              {!isViewer && (
                <Button href="/sell/new" size="sm" fullWidth>
                  <Plus size={16} /> {t.header.newListing}
                </Button>
              )}
              {isReviewer && (
                <Button
                  href="/verifications"
                  variant="secondary"
                  size="sm"
                  fullWidth
                >
                  <BadgeCheck size={16} /> {t.header.verifications}
                </Button>
              )}
              {user.isAdmin && (
                <>
                  <Button
                    href="/stores"
                    variant="secondary"
                    size="sm"
                    fullWidth
                  >
                    <Store size={16} /> {t.header.stores}
                  </Button>
                  <Button
                    href="/condominiums"
                    variant="secondary"
                    size="sm"
                    fullWidth
                  >
                    <Building2 size={16} /> {t.header.condominiums}
                  </Button>
                  <Button
                    href="/admins"
                    variant="secondary"
                    size="sm"
                    fullWidth
                  >
                    <ShieldCheck size={16} /> {t.header.admins}
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                size="sm"
                fullWidth
                onClick={handleLogout}
              >
                <LogOut size={16} /> {t.header.signOut}
              </Button>
            </div>
          ) : (
            <Button href="/login" size="sm" fullWidth>
              {t.header.signIn}
            </Button>
          )}
        </div>
      )}
    </header>
  );
}

// Platform admins get their management pages grouped in one dropdown so they
// don't crowd the header; on small screens they live in the hamburger menu.
function AdminMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const { t } = useI18n();

  const items = [
    { href: "/verifications", icon: BadgeCheck, label: t.header.verifications },
    { href: "/stores", icon: Store, label: t.header.stores },
    { href: "/condominiums", icon: Building2, label: t.header.condominiums },
    { href: "/admins", icon: ShieldCheck, label: t.header.admins },
  ];
  const active = items.some((i) => pathname.startsWith(i.href));

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative hidden sm:block">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn(active && "bg-cream-100")}
      >
        <ShieldCheck size={16} /> {t.header.adminMenu}
        <ChevronDown
          size={14}
          className={cn("transition-transform", open && "rotate-180")}
        />
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-52 overflow-hidden rounded-xl border border-line bg-paper py-1 shadow-lg"
        >
          {items.map(({ href, icon: Icon, label }) => (
            <Link
              key={href}
              href={href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-2 px-3 py-2 text-sm text-ink-600 hover:bg-cream-100 hover:text-ink",
                pathname.startsWith(href) && "font-semibold text-ink",
              )}
            >
              <Icon size={16} /> {label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

// Viewers who came in through a TV show's QR code only get a way back to the
// store and to their account: no search, community feed, or other pages.
function StoreModeHeader({ storeId }: { storeId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const home = storeHref(storeId);
  // Come back to the product being viewed; from the auth pages themselves,
  // the forms already default to the store.
  const onAuthPage = pathname === "/login" || pathname === "/register";
  const next = onAuthPage ? "" : `?next=${encodeURIComponent(pathname)}`;

  async function handleLogout() {
    await logout();
    router.push(home);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-cream/90 backdrop-blur supports-[backdrop-filter]:bg-cream/70">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
        <Link href={home} className="flex items-center gap-2 shrink-0">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white font-black text-lg">
            M
          </span>
          <span className="font-black text-lg tracking-tight text-ink hidden sm:inline">
            MyVizo
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {user ? (
            <>
              <Avatar name={user.name} size={34} />
              <button
                onClick={handleLogout}
                className="text-xs font-medium text-ink-400 hover:text-ink ml-1"
              >
                {t.header.signOut}
              </button>
            </>
          ) : (
            <>
              <Button href={`/login${next}`} variant="ghost" size="sm">
                {t.header.signIn}
              </Button>
              <Button href={`/register${next}`} size="sm">
                {t.header.join}
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function BareHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-cream/90 backdrop-blur supports-[backdrop-filter]:bg-cream/70">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 sm:px-6">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white font-black text-lg">
          M
        </span>
        <span className="font-black text-lg tracking-tight text-ink hidden sm:inline">
          MyVizo
        </span>
      </div>
    </header>
  );
}
