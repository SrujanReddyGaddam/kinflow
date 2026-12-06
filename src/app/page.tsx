import { KinFlowApp } from "@/components/KinFlowApp";
import { getDashboardPayload } from "@/lib/kinflow-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialDashboard = await getDashboardPayload();
  return <KinFlowApp initialDashboard={initialDashboard} />;
}
