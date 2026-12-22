import { Suspense } from "react";
import { isSuperAdminAuthenticated } from "@/lib/auth";
import { SuperAdminUserDetailsView } from "@/components/SuperAdminUserDetailsView";
import { SuperAdminLogin } from "@/components/SuperAdminLogin";

async function UserDetailsGate({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const authed = await isSuperAdminAuthenticated();
  if (!authed) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-12">
        <SuperAdminLogin />
      </div>
    );
  }
  const { username } = await params;
  return <SuperAdminUserDetailsView username={decodeURIComponent(username)} />;
}

export default function SuperAdminUserDetailsPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-slate-500">
            Loading user details...
          </div>
        }
      >
        <UserDetailsGate params={params} />
      </Suspense>
    </main>
  );
}
