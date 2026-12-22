
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ReceiptText,
  History,
  ChartNoAxesCombined,
  LogOut,
  FileCheck,
  Pencil,
  Wallet,
  CalendarDays,
  Search,
  Bell,
  ChevronDown,
  ArrowUpRight,
  CalendarRange,
  Menu,
  X,
} from "lucide-react";

type Period = "Today" | "Week" | "Month" | "Custom";

const navigation = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Billing Workbench", href: "/", icon: ReceiptText },
];

const stats = [
  {
    label: "Bills Adjusted",
    description: "Unique bills modified",
    icon: FileCheck,
    color: "blue",
  },
  {
    label: "Total Edits",
    description: "Individual modifications",
    icon: Pencil,
    color: "violet",
  },
  {
    label: "Additional Amount",
    description: "Total amount added",
    icon: Wallet,
    color: "emerald",
  },
  {
    label: "Bills Today",
    description: "Bills adjusted today",
    icon: CalendarDays,
    color: "amber",
  },
];

export function UserDashboard() {
  const router = useRouter();

  const [period, setPeriod] = useState<Period>("Week");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [search, setSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    try {
      setLoggingOut(true);

      const response = await fetch("/api/auth/logout", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error("Logout failed");
      }

      router.push("/login");
      router.refresh();
    } catch {
      setLoggingOut(false);
      alert("Unable to log out. Please try again.");
    }
  }

  const statColors: Record<string, string> = {
    blue: "bg-blue-50 text-blue-600",
    violet: "bg-violet-50 text-violet-600",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <button
          aria-label="Close sidebar"
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-slate-100 px-6">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Bill<span className="text-indigo-600">Flow</span>
            </h1>
            <p className="text-xs text-slate-500">
              Billing Management
            </p>
          </div>

          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-4 pt-7">
          <p className="mb-3 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-400">
            Workspace
          </p>

          <nav className="space-y-1">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/dashboard";

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon size={19} />
                  {item.label}

                  {active && (
                    <span className="ml-auto h-2 w-2 rounded-full bg-indigo-600" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto border-t border-slate-100 p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
              U
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">
                My Account
              </p>
              <p className="text-xs text-slate-500">
                Regular User
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
          >
            <LogOut size={19} />
            {loggingOut ? "Logging out..." : "Logout"}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="min-h-screen lg:pl-64">

        {/* Top header */}
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>

            <div>
              <p className="text-xs text-slate-500">
                Workspace / Dashboard
              </p>
              <h2 className="text-lg font-bold text-slate-900">
                Overview
              </h2>
            </div>
          </div>

         
<div className="flex items-center">
  <button
    aria-label="Notifications"
    className="rounded-xl border border-slate-200 p-2.5 text-slate-500 transition hover:bg-slate-50 hover:text-indigo-600"
  >
    <Bell size={19} />
  </button>
</div>

        </header>

        <div className="mx-auto max-w-7xl space-y-7 p-4 sm:p-8">

          {/* Welcome section */}
          <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Welcome back!
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Here&apos;s an overview of your billing activities.
              </p>
            </div>

            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <ReceiptText size={18} />
              Open Billing Workbench
              <ArrowUpRight size={16} />
            </Link>
          </section>

          {/* Analytics cards */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">
                Performance Overview
              </h2>
              <span className="text-xs text-slate-400">
                Your personal activity
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((stat) => {
                const Icon = stat.icon;

                return (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="flex items-center justify-between">
                      <div className={`rounded-xl p-3 ${statColors[stat.color]}`}>
                        <Icon size={21} />
                      </div>
                      <span className="text-xs font-medium text-slate-400">
                        All time
                      </span>
                    </div>

                    <div className="mt-5">
                      <p className="text-3xl font-bold text-slate-900">
                        —
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">
                        {stat.label}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {stat.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Activity and date filters */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Billing Activity
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Track the number of bills you adjust over time.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {(["Today", "Week", "Month", "Custom"] as Period[]).map(
                  (item) => (
                    <button
                      key={item}
                      onClick={() => setPeriod(item)}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                        period === item
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}
              </div>
            </div>

            {period === "Custom" && (
              <div className="mt-5 flex flex-wrap items-end gap-4 rounded-xl bg-slate-50 p-4">
                <label className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-600">
                    Start date
                  </span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </label>

                <label className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-600">
                    End date
                  </span>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </label>

                <button
                  disabled={!startDate || !endDate}
                  className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Apply dates
                </button>
              </div>
            )}

            <div className="mt-6 flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
              <div className="rounded-full bg-white p-4 shadow-sm">
                <ChartNoAxesCombined
                  size={30}
                  className="text-indigo-400"
                />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-slate-700">
                No activity data available yet
              </h3>
              <p className="mt-2 max-w-sm text-xs leading-5 text-slate-400">
                Your billing activity chart will appear here once your
                invoice modifications are recorded.
              </p>
            </div>
          </section>

          {/* Recent activity */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:p-6">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Recent Billing Activity
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Review your recently modified bills.
                </p>
              </div>

              <div className="relative">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  placeholder="Search bill ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-indigo-500 sm:w-64"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Bill ID</th>
                    <th className="px-6 py-4 font-semibold">Date & Time</th>
                    <th className="px-6 py-4 font-semibold">Total Edits</th>
                    <th className="px-6 py-4 font-semibold">Additional Amount</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 font-semibold">Details</th>
                  </tr>
                </thead>

                <tbody>
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center">
                      <History
                        size={28}
                        className="mx-auto text-slate-300"
                      />
                      <p className="mt-3 text-sm font-semibold text-slate-600">
                        No billing records found
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Your adjusted bills will appear here.
                      </p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex flex-col justify-between gap-2 border-t border-slate-100 px-6 py-4 text-xs text-slate-400 sm:flex-row">
              <span>Showing 0 billing records</span>
              <span>Personal billing activity</span>
            </div>
          </section>

          {/* Footer */}
          <footer className="pb-4 text-center text-xs text-slate-400">
            BillFlow Billing Management · Personal Workspace
          </footer>
        </div>
      </main>
    </div>
  );
}
