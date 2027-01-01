import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { todayISO } from "@/lib/personal";
import { getPersonalItem } from "@/services/personal.service";
import { PersonalDetail } from "@/components/personal/PersonalDetail";

export default async function PersonalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAuth();
  const item = await getPersonalItem(user.id, (await params).id);
  if (!item) notFound();
  return <PersonalDetail key={item.id + ":" + item.revision} item={item} today={todayISO()} />;
}
