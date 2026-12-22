"use client";

import React, { useCallback, useEffect, useState } from "react";
import { SuperAdminShell } from "./SuperAdminShell";
import {
  Users,
  UserCheck,
  LogIn,
  FileText,
  Image as ImageIcon,
  Download,
  UserPlus,
  AlertCircle,
} from "lucide-react";

interface SummaryStats {
  totalUsers: number;
  activeUsers: number;
  totalLogins: number;
  totalPdfUploads: number;
  totalImageUploads: number;
  totalPdfDownloads: number;
  totalImageDownloads: number;
}

export function SuperAdminDashboard() {
  const [summary, setSummary] = useState<SummaryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [formMsg, setFormMsg] = useState("");

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/superadmin/analytics");
      if (!res.ok) {
        throw new Error("Failed to load Super Admin analytics.");
      }
      const json = await res.json();
      setSummary(json.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setFormMsg("");
    setCreating(true);
    try {
      const res = await fetch("/api/superadmin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: newUsername, password: newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormMsg(json.error || "Could not create user.");
        return;
      }
      setNewUsername("");
      setNewPassword("");
      setFormMsg(`Created user "${json.user.username}".`);
      await loadSummary();
    } finally {
      setCreating(false);
    }
  }

  return (
    <SuperAdminShell
      title="Dashboard"
      subtitle="Live overview of users, logins, PDF & image uploads, and user creation"
      loading={loading}
      onRefresh={loadSummary}
    >
      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {summary && (
        <div className="space-y-8">
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Users className="h-4 w-4 text-indigo-600" />
                Total Users
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {summary.totalUsers}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <UserCheck className="h-4 w-4 text-emerald-600" />
                Active Users
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-emerald-700">
                {summary.activeUsers}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <LogIn className="h-4 w-4 text-blue-600" />
                Total Logins
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {summary.totalLogins}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <FileText className="h-4 w-4 text-purple-600" />
                Total PDFs
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {summary.totalPdfUploads}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <ImageIcon className="h-4 w-4 text-amber-600" />
                Total Images
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {summary.totalImageUploads}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Download className="h-4 w-4 text-indigo-600" />
                PDF DL
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-indigo-700">
                {summary.totalPdfDownloads ?? 0}
              </div>
            </div>

            <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:col-span-1">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Download className="h-4 w-4 text-teal-600" />
                Img DL
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-teal-700">
                {summary.totalImageDownloads ?? 0}
              </div>
            </div>
          </div>

          {/* Create User Form */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              Create Authorized User
            </h2>
            <form
              onSubmit={handleCreateUser}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  User ID
                </label>
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="e.g. john_billing"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Password
                </label>
                <input
                  type="text"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                {creating ? "Creating..." : "Create User"}
              </button>
            </form>
            {formMsg && (
              <p className="mt-2 text-xs font-medium text-indigo-700">
                {formMsg}
              </p>
            )}
          </div>
        </div>
      )}
    </SuperAdminShell>
  );
}
