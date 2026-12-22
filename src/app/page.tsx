import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { InvoiceWorkbench } from "@/components/InvoiceWorkbench";

async function AuthenticatedDashboard() {
  if (!(await isAuthenticated())) {
    redirect("/login");
  }
  return <InvoiceWorkbench />;
}

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-slate-500 sm:px-6 lg:px-8">
            Loading dashboard...
          </div>
        }
      >
        <AuthenticatedDashboard />
      </Suspense>
    </main>
  );
}
