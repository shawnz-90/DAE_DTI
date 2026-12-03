import { notFound } from "next/navigation";
import { getDae } from "@/lib/demo-store";
import { OrderEditor } from "@/components/order-editor";
export const dynamic = "force-dynamic";
export default async function DaePage({ params }: { params: Promise<{ id: string }> }) {
  const dae = getDae((await params).id);
  if (!dae) notFound();
  return <OrderEditor key={dae.id} initial={dae} />;
}
