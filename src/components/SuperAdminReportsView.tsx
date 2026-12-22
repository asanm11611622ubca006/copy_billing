"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SuperAdminShell } from "./SuperAdminShell";
import { CalendarDays, Clock, AlertCircle } from "lucide-react";

interface DailyReport {
  date: string;
  logins: number;
  pdfUploads: number;
  imageUploads: number;
  pdfDownloads: number;
  imageDownloads: number;
}

interface RecentEvent {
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
}

export function SuperAdminReportsView() {
  const [dailyReports, setDailyReports] = useState<DailyReport[]>([]);
  const [recentEvents, setRecentEvents] = useState<RecentEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/superadmin/analytics");
      if (!res.ok) throw new Error("Failed to load reports.");
      const json = await res.json();
      setDailyReports(json.dailyReports || []);
      setRecentEvents(json.recentEvents || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  return (
    <SuperAdminShell
      title="Reports & History"
      subtitle="Day-by-day login, PDF upload, and image upload reports with recent activity"
      loading={loading}
      onRefresh={loadReports}
    >
      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
            <CalendarDays className="h-4 w-4 text-indigo-600" />
            Daily Activity Report
          </h2>
          {dailyReports.length === 0 ? (
            <p className="text-xs text-slate-500">No activity recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-2 font-semibold whitespace-nowrap">Date</th>
                    <th className="pb-2 text-right font-semibold whitespace-nowrap">Logins</th>
                    <th className="pb-2 text-right font-semibold whitespace-nowrap">PDFs</th>
                    <th className="pb-2 text-right font-semibold whitespace-nowrap">Images</th>
                    <th className="pb-2 text-right font-semibold whitespace-nowrap">PDF DL</th>
                    <th className="pb-2 text-right font-semibold whitespace-nowrap">Img DL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dailyReports.map((d) => (
                    <tr key={d.date}>
                      <td className="py-2 font-mono font-medium text-slate-800 whitespace-nowrap">
                        {d.date}
                      </td>
                      <td className="py-2 text-right font-mono">{d.logins}</td>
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
            <Clock className="h-4 w-4 text-indigo-600" />
            Recent Login & Upload History
          </h2>
          {recentEvents.length === 0 ? (
            <p className="text-xs text-slate-500">No events recorded yet.</p>
          ) : (
            <ul className="max-h-[480px] space-y-2 overflow-y-auto text-xs">
              {recentEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                >
                  <div>
                    <Link
                      href={`/superadmin/users/${encodeURIComponent(ev.username)}`}
                      className="font-mono font-semibold text-indigo-700 underline-offset-2 hover:text-indigo-900 hover:underline"
                    >
                      {ev.username}
                    </Link>{" "}
                    <span className="text-slate-600">
                      {ev.type === "login"
                        ? "logged in"
                        : ev.type === "pdf_upload"
                          ? "uploaded a PDF"
                          : ev.type === "image_upload"
                            ? "uploaded an Image"
                            : ev.type === "pdf_download"
                              ? "downloaded a PDF"
                              : "downloaded an Image"}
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
    </SuperAdminShell>
  );
}
