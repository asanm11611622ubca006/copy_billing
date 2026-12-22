"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SuperAdminShell } from "./SuperAdminShell";
import { Power, Trash2, AlertCircle, Search } from "lucide-react";

interface UserStat {
  username: string;
  active: boolean;
  createdAt: string;
  loginCount: number;
  pdfCount: number;
  imageCount: number;
  pdfDownloadCount: number;
  imageDownloadCount: number;
  lastLogin: string | null;
}

export function SuperAdminUsersView() {
  const [users, setUsers] = useState<UserStat[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/superadmin/analytics");
      if (!res.ok) throw new Error("Failed to load users.");
      const json = await res.json();
      setUsers(json.users || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function handleToggleActive(username: string, currentActive: boolean) {
    await fetch("/api/superadmin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, active: !currentActive }),
    });
    await loadUsers();
  }

  async function handleDeleteUser(username: string) {
    await fetch("/api/superadmin/users", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });
    await loadUsers();
  }

  const filtered = users.filter((u) =>
    u.username.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <SuperAdminShell
      title="Users & Activity"
      subtitle="Manage authorized user accounts, active status, and per-user upload counts"
      loading={loading}
      onRefresh={loadUsers}
    >
      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="text-base font-semibold text-slate-900">
            Authorized Users & Activity ({filtered.length})
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search User ID..."
              className="w-full rounded-xl border border-slate-200 py-1.5 pr-3 pl-9 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="pb-2 font-semibold">User ID</th>
                <th className="pb-2 font-semibold">Status</th>
                <th className="pb-2 text-right font-semibold">Logins</th>
                <th className="pb-2 text-right font-semibold">PDFs</th>
                <th className="pb-2 text-right font-semibold">Images</th>
                <th className="pb-2 text-right font-semibold">PDF DL</th>
                <th className="pb-2 text-right font-semibold">Img DL</th>
                <th className="pb-2 pl-4 font-semibold">Last Login</th>
                <th className="pb-2 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => (
                <tr key={u.username}>
                  <td className="py-2.5 font-mono font-semibold text-slate-900">
                    <Link
                      href={`/superadmin/users/${encodeURIComponent(u.username)}`}
                      className="text-indigo-700 underline-offset-2 hover:text-indigo-900 hover:underline"
                    >
                      {u.username}
                    </Link>
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        u.active
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {u.active ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="py-2.5 text-right font-mono">
                    {u.loginCount}
                  </td>
                  <td className="py-2.5 text-right font-mono">{u.pdfCount}</td>
                  <td className="py-2.5 text-right font-mono">
                    {u.imageCount}
                  </td>
                  <td className="py-2.5 text-right font-mono text-indigo-700">
                    {u.pdfDownloadCount ?? 0}
                  </td>
                  <td className="py-2.5 text-right font-mono text-teal-700">
                    {u.imageDownloadCount ?? 0}
                  </td>
                  <td className="py-2.5 pl-4 text-xs text-slate-500">
                    {u.lastLogin
                      ? new Date(u.lastLogin).toLocaleString()
                      : "Never"}
                  </td>
                  <td className="py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(u.username, u.active)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Power className="h-3.5 w-3.5" />
                        {u.active ? "Disable" : "Enable"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u.username)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </SuperAdminShell>
  );
}
