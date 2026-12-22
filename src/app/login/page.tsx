import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

async function LoginGate() {
  if (await isAuthenticated()) {
    redirect("/");
  }
  return <LoginForm />;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 text-slate-900">
      <Suspense
        fallback={
          <div className="text-sm text-slate-500">Loading sign in...</div>
        }
      >
        <LoginGate />
      </Suspense>
    </main>
  );
}
