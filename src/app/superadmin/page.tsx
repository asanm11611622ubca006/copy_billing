import { Suspense } from "react";
import { isSuperAdminAuthenticated } from "@/lib/auth";
import { SuperAdminDashboard } from "@/components/SuperAdminDashboard";
import { SuperAdminLogin } from "@/components/SuperAdminLogin";

async function SuperAdminGate() {
  const authed = await isSuperAdminAuthenticated();
  if (!authed) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-12">
        <SuperAdminLogin />
      </div>
    );
  }
  return <SuperAdminDashboard />;
}

export default function SuperAdminPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-slate-500">
            Loading Super Admin...
          </div>
        }
      >
        <SuperAdminGate />
      </Suspense>
    </main>
  );
}
