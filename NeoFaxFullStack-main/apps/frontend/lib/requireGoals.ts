import "server-only";

import { redirect } from "next/navigation";
import { getGoals, type Goals } from "@/actions/goals";

// Required on every (app) page except /account. No reverse onboarding guard: redirect-loop risk.
// Only the API's "User goals not found" 404 redirects; other failures reach the retry screen.
export async function requireGoals(): Promise<Goals> {
  const goals = await getGoals();
  if (!goals) redirect("/onboarding/experience");
  return goals;
}
