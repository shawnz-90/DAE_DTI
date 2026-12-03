import { MappingWorkbench } from "@/components/mapping-workbench";
export default async function MappingsPage({ searchParams }: { searchParams: Promise<{ dae?: string }> }) {
  return <MappingWorkbench daeId={(await searchParams).dae} />;
}
