import { requireAuth } from "@/lib/auth";
import { todayISO } from "@/lib/personal";
import { PersonalForm } from "@/components/personal/PersonalForm";

export default async function NewPersonalPage() {
  await requireAuth();
  return <PersonalForm today={todayISO()} />;
}
