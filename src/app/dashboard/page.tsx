
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { UserDashboard } from "@/components/UserDashboard";

export default async function DashboardPage() {
  const authenticated = await isAuthenticated();

  if (!authenticated) {
    redirect("/login");
  }

  return <UserDashboard />;
}
