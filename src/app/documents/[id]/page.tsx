import { redirect } from "next/navigation";
export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/orders/${encodeURIComponent((await params).id)}`);
}
