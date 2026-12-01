import { getProfile } from "@/actions/auth";
import { getGoals } from "@/actions/goals";
import { AccountContent } from "@/components/account/AccountContent";

export default async function AccountPage() {
// Exempt from requireGoals(): logout and account deletion must remain reachable.
  const [profile, goals] = await Promise.all([getProfile(), getGoals()]);
  return <AccountContent profile={profile} goals={goals} />;
}
