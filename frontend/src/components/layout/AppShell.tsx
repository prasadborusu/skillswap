"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  Calendar,
  ClipboardCheck,
  GraduationCap,
  Home,
  LogOut,
  Menu,
  PlayCircle,
  Plus,
  Search,
  ShieldCheck,
  UserCircle,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [topSearch, setTopSearch] = useState("");

  const studentNav = [
    { href: "/dashboard", label: "Dashboard", icon: Home, accent: "text-blue-600" },
    { href: "/videos", label: "Skill Exchange", icon: PlayCircle, accent: "text-rose-600" },
    { href: "/tests", label: "Tests", icon: ClipboardCheck, accent: "text-cyan-600" },
    { href: "/hubs", label: "Learning Hubs", icon: BookOpen, accent: "text-emerald-600" },
    { href: "/events", label: "Campus Events", icon: Calendar, accent: "text-amber-600" },
    { href: "/notifications", label: "Notifications", icon: Bell, accent: "text-pink-600" },
    { href: "/profile", label: "Profile & Skills", icon: UserCircle, accent: "text-sky-600" },
  ];

  const teacherNav = [
    { href: "/teacher", label: "Teacher Dashboard", icon: GraduationCap, accent: "text-indigo-600" },
    { href: "/tests", label: "Tests", icon: ClipboardCheck, accent: "text-cyan-600" },
    { href: "/videos", label: "Skill Exchange", icon: PlayCircle, accent: "text-rose-600" },
    { href: "/hubs", label: "Learning Hubs", icon: BookOpen, accent: "text-emerald-600" },
    { href: "/events", label: "Campus Events", icon: Calendar, accent: "text-amber-600" },
    { href: "/notifications", label: "Notifications", icon: Bell, accent: "text-pink-600" },
    { href: "/profile", label: "Profile", icon: UserCircle, accent: "text-sky-600" },
  ];

  const adminNav = [
    { href: "/admin", label: "Admin Console", icon: ShieldCheck, accent: "text-indigo-600" },
    { href: "/tests", label: "Tests", icon: ClipboardCheck, accent: "text-cyan-600" },
    { href: "/videos", label: "Skill Exchange", icon: PlayCircle, accent: "text-rose-600" },
    { href: "/hubs", label: "Learning Hubs", icon: BookOpen, accent: "text-emerald-600" },
    { href: "/events", label: "Campus Events", icon: Calendar, accent: "text-amber-600" },
    { href: "/notifications", label: "Notifications", icon: Bell, accent: "text-pink-600" },
    { href: "/profile", label: "Profile", icon: UserCircle, accent: "text-sky-600" },
  ];

  const navItems =
    user?.role === "ADMIN" ? adminNav : user?.role === "TEACHER" ? teacherNav : studentNav;

  const mobileBottomNav =
    user?.role === "ADMIN"
      ? [adminNav[0], adminNav[1], adminNav[2], adminNav[3], adminNav[4]]
      : user?.role === "TEACHER"
      ? [teacherNav[0], teacherNav[1], teacherNav[2], teacherNav[3], teacherNav[4]]
      : [
          { href: "/dashboard", label: "Home", icon: Home, accent: "text-blue-600" },
          { href: "/videos", label: "Exchange", icon: PlayCircle, accent: "text-rose-600" },
          { href: "/tests", label: "Tests", icon: ClipboardCheck, accent: "text-cyan-600" },
          { href: "/hubs", label: "Hubs", icon: BookOpen, accent: "text-emerald-600" },
          { href: "/events", label: "Events", icon: Calendar, accent: "text-amber-600" },
        ];

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = topSearch.trim();
    router.push(q ? `/videos?q=${encodeURIComponent(q)}` : "/videos");
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/40 text-slate-900">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f294a] to-blue-600 text-white font-bold text-sm shadow-xs">
                SS
              </div>
              <div>
                <span className="text-base font-bold text-[#0f294a]">SkillSwap</span>
                <span className="hidden sm:inline-block ml-2 text-xs text-slate-500">
                  Share What You Know. Learn What You Don&apos;t.
                </span>
              </div>
            </Link>
            <div className="flex items-center gap-2">
              <Link href="/login">
                <Button variant="outline" size="sm">Sign in</Button>
              </Link>
              <Link href="/register">
                <Button size="sm" className="bg-gradient-to-r from-[#0f294a] to-blue-600">
                  Join SkillSwap
                </Button>
              </Link>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      </div>
    );
  }

  const initials = user.full_name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col">
      {/* YouTube-style Sticky Top Bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 backdrop-blur px-3 sm:px-5">
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            onClick={() => {
              if (window.innerWidth < 1024) setMobileOpen(!mobileOpen);
              else setSidebarCollapsed(!sidebarCollapsed);
            }}
            className="rounded-full p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Toggle navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link
            href={user.role === "ADMIN" ? "/admin" : user.role === "TEACHER" ? "/teacher" : "/dashboard"}
            className="flex items-center gap-2"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#0f294a] via-blue-700 to-rose-600 text-white font-bold text-xs shadow-xs">
              SS
            </div>
            <span className="text-base font-bold tracking-tight text-[#0f294a] hidden sm:inline">
              SkillSwap
            </span>
          </Link>
        </div>

        {/* Center YouTube-style Search Pill */}
        <form onSubmit={handleSearchSubmit} className="flex-1 max-w-xl">
          <div className="flex items-center rounded-full border border-slate-300 bg-slate-50 focus-within:border-blue-600 focus-within:bg-white overflow-hidden">
            <input
              type="text"
              placeholder="Search skill videos, Python, UI/UX..."
              value={topSearch}
              onChange={(e) => setTopSearch(e.target.value)}
              className="w-full bg-transparent px-4 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              className="border-l border-slate-300 bg-slate-100 hover:bg-slate-200 px-4 py-1.5 text-slate-600 cursor-pointer"
              aria-label="Search"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Right Actions: + Create, Bell, Avatar */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <Link href="/videos?upload=1">
            <Button size="sm" variant="secondary" className="rounded-full px-3">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Create</span>
            </Button>
          </Link>
          <Link
            href="/notifications"
            className="rounded-full p-2 text-slate-600 hover:bg-slate-100"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
          </Link>
          <Link
            href="/profile"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#0f294a] to-blue-600 text-xs font-bold text-white"
            title={`${user.full_name} (${user.role})`}
          >
            {initials}
          </Link>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Desktop Collapsible Left Sidebar */}
        <aside
          className={cn(
            "hidden lg:flex flex-col justify-between border-r border-slate-200 bg-white sticky top-14 h-[calc(100vh-3.5rem)] transition-all shrink-0",
            sidebarCollapsed ? "w-20" : "w-60"
          )}
        >
          <nav className="mt-3 space-y-1 px-2.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center rounded-xl py-2.5 text-sm font-medium transition-colors",
                    sidebarCollapsed ? "justify-center px-2" : "gap-3.5 px-3.5",
                    active
                      ? "bg-[#0f294a] text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  )}
                  title={item.label}
                >
                  <Icon className={cn("h-5 w-5 shrink-0", active ? "text-white" : item.accent)} />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-slate-200 p-3">
            {!sidebarCollapsed && (
              <div className="mb-2 px-2">
                <p className="truncate text-xs font-semibold text-slate-800">{user.full_name}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-700">{user.role}</p>
              </div>
            )}
            <button
              onClick={handleLogout}
              className={cn(
                "flex w-full items-center rounded-xl py-2 text-sm font-medium text-red-600 hover:bg-red-50 cursor-pointer",
                sidebarCollapsed ? "justify-center px-2" : "gap-3 px-3.5"
              )}
              title="Sign out"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span>Sign out</span>}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
            <aside className="relative z-10 w-64 bg-white h-full shadow-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100">
                  <span className="font-bold text-[#0f294a]">SkillSwap</span>
                  <button
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav className="mt-3 space-y-1 px-3">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium",
                          active ? "bg-[#0f294a] text-white" : "text-slate-700 hover:bg-slate-100"
                        )}
                      >
                        <Icon className={cn("h-5 w-5 shrink-0", active ? "text-white" : item.accent)} />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>
              <div className="border-t border-slate-200 p-4">
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 min-w-0 px-4 py-5 pb-24 lg:pb-8 sm:px-6 lg:px-8">{children}</main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="grid grid-cols-5 h-16">
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-[11px] font-medium",
                  active ? "text-[#0f294a] font-semibold" : "text-slate-500"
                )}
              >
                <Icon className={cn("h-5 w-5", active ? item.accent : "text-slate-400")} />
                <span className="truncate max-w-[64px]">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
