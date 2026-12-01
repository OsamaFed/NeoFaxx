import { requireGoals } from "@/lib/server/requireGoals";
import { GoalsPageContent } from "@/components/goals/GoalsPageContent";

export default async function GoalsPage() {
  const goals = await requireGoals();
  return <GoalsPageContent goals={goals} />;
}
