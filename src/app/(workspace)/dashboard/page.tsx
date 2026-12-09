import { DashboardShell } from "@/features/dashboard/components/DashboardShell";
import { getDashboardOverview } from "@/features/dashboard/dashboard.queries";

export default async function DashboardPage() {
  const overview = await getDashboardOverview();
  return <DashboardShell overview={overview} />;
}
