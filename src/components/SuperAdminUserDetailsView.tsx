"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SuperAdminShell } from "./SuperAdminShell";
import {
  ArrowLeft,
  User,
  LogIn,
  FileText,
  Image as ImageIcon,
  Download,
  CalendarDays,
  Clock,
  Activity,
  AlertCircle,
} from "lucide-react";

interface UserEvent {
  id: string;
  type:
    | "login"
    | "pdf_upload"
    | "image_upload"
    | "pdf_download"
    | "image_download";
  username: string;
  timestamp: string;
  date: string;
  fileName?: string;
  fileSize?: number;
  businessName?: string;
  invoiceNumber?: string;
  originalTotal?: number;
  finalTotal?: number;
  currency?: string;
}

interface UserDetailsResponse {
  user: {
    username: string;
    active: boolean;
    createdAt: string;
  };
  periodDays: number;
  summary: {
    totalLogins: number;
    totalPdfs: number;
    totalImages: number;
    totalPdfDownloads: number;
    totalImageDownloads: number;
    totalActivity: number;
    allTimeLogins: number;
    allTimePdfs: number;
    allTimeImages: number;
    allTimePdfDownloads: number;
    allTimeImageDownloads: number;
    lastLogin: string | null;
  };
  dailyReports: Array<{
    date: string;
    logins: number;
    pdfUploads: number;
    imageUploads: number;
    pdfDownloads: number;
    imageDownloads: number;
  }>;
  loginHistory: UserEvent[];
  pdfUploads: UserEvent[];
  imageUploads: UserEvent[];
  activityHistory: UserEvent[];
}

function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SuperAdminUserDetailsView({ username }: { username: string }) {
  const [data, setData] = useState<UserDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAllDays, setShowAllDays] = useState(false);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/superadmin/users/${encodeURIComponent(username)}`
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || "Failed to load user details.");
      }
      const json = (await res.json()) as UserDetailsResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load details.");
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const visibleDailyReports = data
    ? showAllDays
      ? data.dailyReports
      : data.dailyReports.filter(
          (d) =>
            d.logins > 0 ||
            d.pdfUploads > 0 ||
            d.imageUploads > 0 ||
            (d.pdfDownloads ?? 0) > 0 ||
            (d.imageDownloads ?? 0) > 0
        )
    : [];

  return (
    <SuperAdminShell
      title={`User Details: ${username}`}
      subtitle="Complete activity, login history, PDF uploads, and daily reports for the past 30 days"
      loading={loading}
      onRefresh={loadDetails}
    >
      <div className="mb-5">
        <Link
          href="/superadmin/users"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Users & Activity
        </Link>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* User Identity Card */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <User className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-lg font-bold text-slate-900">
                    {data.user.username}
                  </span>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      data.user.active
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {data.user.active ? "Active" : "Disabled"}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  User ID: <span className="font-mono">{data.user.username}</span>{" "}
                  • Created: {new Date(data.user.createdAt).toLocaleString()}
                </div>
              </div>
            </div>
            <div className="text-xs text-slate-500 sm:text-right">
              <div>Last Login</div>
              <div className="mt-0.5 font-medium text-slate-800">
                {data.summary.lastLogin
                  ? new Date(data.summary.lastLogin).toLocaleString()
                  : "Never"}
              </div>
            </div>
          </div>

          {/* 30-Day Summary KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <LogIn className="h-4 w-4 text-blue-600" />
                Logins (30d)
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {data.summary.totalLogins}
              </div>
              <div className="text-[11px] text-slate-400">
                All-time: {data.summary.allTimeLogins}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <FileText className="h-4 w-4 text-purple-600" />
                PDFs Uploaded (30d)
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {data.summary.totalPdfs}
              </div>
              <div className="text-[11px] text-slate-400">
                All-time: {data.summary.allTimePdfs}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <ImageIcon className="h-4 w-4 text-amber-600" />
                Images Uploaded (30d)
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {data.summary.totalImages}
              </div>
              <div className="text-[11px] text-slate-400">
                All-time: {data.summary.allTimeImages}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Download className="h-4 w-4 text-indigo-600" />
                PDF DL (30d)
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-indigo-700">
                {data.summary.totalPdfDownloads ?? 0}
              </div>
              <div className="text-[11px] text-slate-400">
                All-time: {data.summary.allTimePdfDownloads ?? 0}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Download className="h-4 w-4 text-teal-600" />
                Img DL (30d)
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-teal-700">
                {data.summary.totalImageDownloads ?? 0}
              </div>
              <div className="text-[11px] text-slate-400">
                All-time: {data.summary.allTimeImageDownloads ?? 0}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Activity className="h-4 w-4 text-emerald-600" />
                Total Events (30d)
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-emerald-700">
                {data.summary.totalActivity}
              </div>
              <div className="text-[11px] text-slate-400">
                Past {data.periodDays} days
              </div>
            </div>
          </div>

          {/* Uploaded PDFs Details */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-purple-600" />
              Uploaded PDFs — Last 30 Days ({data.pdfUploads.length})
            </h2>
            {data.pdfUploads.length === 0 ? (
              <p className="text-xs text-slate-500">
                No PDFs uploaded by this user in the past 30 days.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="pb-2 font-semibold">Date & Time</th>
                      <th className="pb-2 font-semibold">File Name</th>
                      <th className="pb-2 font-semibold">Size</th>
                      <th className="pb-2 font-semibold">Business / Invoice #</th>
                      <th className="pb-2 text-right font-semibold">
                        Original → Adjusted
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.pdfUploads.map((pdf) => (
                      <tr key={pdf.id}>
                        <td className="py-2.5 text-xs text-slate-600 whitespace-nowrap">
                          {new Date(pdf.timestamp).toLocaleString()}
                        </td>
                        <td className="py-2.5 font-mono text-xs font-medium text-slate-900">
                          {pdf.fileName || "PDF Upload"}
                        </td>
                        <td className="py-2.5 font-mono text-xs text-slate-500">
                          {formatFileSize(pdf.fileSize)}
                        </td>
                        <td className="py-2.5 text-xs text-slate-700">
                          {[pdf.businessName, pdf.invoiceNumber]
                            .filter(Boolean)
                            .join(" • ") || "—"}
                        </td>
                        <td className="py-2.5 text-right font-mono text-xs">
                          {pdf.originalTotal !== undefined &&
                          pdf.finalTotal !== undefined ? (
                            <span>
                              {pdf.currency || "AED"}{" "}
                              {pdf.originalTotal.toFixed(2)} →{" "}
                              <strong className="text-emerald-700">
                                {pdf.finalTotal.toFixed(2)}
                              </strong>
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Daily Activity Report & Login History */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <CalendarDays className="h-4 w-4 text-indigo-600" />
                  Daily Activity Report (30 Days)
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAllDays((v) => !v)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  {showAllDays ? "Active Days Only" : "Show All 30 Days"}
                </button>
              </div>
              {visibleDailyReports.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No activity recorded in the last 30 days.
                </p>
              ) : (
                <div className="max-h-80 overflow-x-auto overflow-y-auto">
                  <table className="w-full min-w-[380px] text-left text-xs">
                    <thead className="sticky top-0 bg-white">
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="pb-2 font-semibold">Date</th>
                        <th className="pb-2 text-right font-semibold">Logins</th>
                        <th className="pb-2 text-right font-semibold">PDFs</th>
                        <th className="pb-2 text-right font-semibold">Images</th>
                        <th className="pb-2 text-right font-semibold">PDF DL</th>
                        <th className="pb-2 text-right font-semibold">Img DL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleDailyReports.map((d) => (
                        <tr key={d.date}>
                          <td className="py-2 font-mono font-medium text-slate-800">
                            {d.date}
                          </td>
                          <td className="py-2 text-right font-mono">
                            {d.logins}
                          </td>
                          <td className="py-2 text-right font-mono">
                            {d.pdfUploads}
                          </td>
                          <td className="py-2 text-right font-mono">
                            {d.imageUploads}
                          </td>
                          <td className="py-2 text-right font-mono text-indigo-700">
                            {d.pdfDownloads ?? 0}
                          </td>
                          <td className="py-2 text-right font-mono text-teal-700">
                            {d.imageDownloads ?? 0}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
                <LogIn className="h-4 w-4 text-blue-600" />
                Login History — Last 30 Days ({data.loginHistory.length})
              </h2>
              {data.loginHistory.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No logins recorded in the past 30 days.
                </p>
              ) : (
                <ul className="max-h-80 space-y-2 overflow-y-auto text-xs">
                  {data.loginHistory.map((ev) => (
                    <li
                      key={ev.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                    >
                      <span className="font-mono font-medium text-slate-800">
                        {ev.date}
                      </span>
                      <span className="text-slate-600">
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Complete 30-Day Activity Timeline */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
              <Clock className="h-4 w-4 text-indigo-600" />
              Complete Activity History — Last 30 Days (
              {data.activityHistory.length})
            </h2>
            {data.activityHistory.length === 0 ? (
              <p className="text-xs text-slate-500">
                No activity recorded in the last 30 days.
              </p>
            ) : (
              <ul className="max-h-96 space-y-2 overflow-y-auto text-xs">
                {data.activityHistory.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          ev.type === "login"
                            ? "bg-blue-50 text-blue-700"
                            : ev.type === "pdf_upload"
                              ? "bg-purple-50 text-purple-700"
                              : ev.type === "image_upload"
                                ? "bg-amber-50 text-amber-700"
                                : ev.type === "pdf_download"
                                  ? "bg-indigo-50 text-indigo-700"
                                  : "bg-teal-50 text-teal-700"
                        }`}
                      >
                        {ev.type === "login"
                          ? "Login"
                          : ev.type === "pdf_upload"
                            ? "PDF Up"
                            : ev.type === "image_upload"
                              ? "Img Up"
                              : ev.type === "pdf_download"
                                ? "PDF DL"
                                : "Img DL"}
                      </span>
                      <span className="text-slate-700">
                        {ev.type === "login"
                          ? "Logged into the application"
                          : ev.type === "pdf_upload"
                            ? `Uploaded PDF${ev.fileName ? `: ${ev.fileName}` : ""}`
                            : ev.type === "image_upload"
                              ? `Uploaded Image${ev.fileName ? `: ${ev.fileName}` : ""}`
                              : ev.type === "pdf_download"
                                ? `Downloaded PDF${ev.fileName ? `: ${ev.fileName}` : ""}`
                                : `Downloaded Image${ev.fileName ? `: ${ev.fileName}` : ""}`}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(ev.timestamp).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </SuperAdminShell>
  );
}
