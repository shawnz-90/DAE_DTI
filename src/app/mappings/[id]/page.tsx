import { notFound } from "next/navigation";
import { MappingWorkbench } from "@/components/mapping-workbench";
export default async function MappingPage({ params }: { params: Promise<{ id: string }> }) {
  if ((await params).id !== "A26000161") notFound();
  return <MappingWorkbench />;
}
