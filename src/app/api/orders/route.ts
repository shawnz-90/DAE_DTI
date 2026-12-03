import { getOrders } from "@/lib/demo-store";
export const dynamic = "force-dynamic";
export function GET() { return Response.json(getOrders()); }
