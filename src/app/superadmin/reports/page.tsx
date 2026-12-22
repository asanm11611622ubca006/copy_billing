import { Suspense } from "react";
import { isSuperAdminAuthenticated } from "@/lib/auth";
import { SuperAdminReportsView } from "@/components/SuperAdminReportsView";
import { SuperAdminLogin } from "@/components/SuperAdminLogin";

async function ReportsGate() {
  const authed = await isSuperAdminAuthenticated();
  if (!authed) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-12">
        <SuperAdminLogin />
      </div>
    );
  }
  return <SuperAdminReportsView />;
}

export default function SuperAdminReportsPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-slate-500">
            Loading Reports & History...
          </div>
        }
      >
        <ReportsGate />
      </Suspense>
    </main>
  );
}
