import { supabase } from "@/lib/supabase";

// See supabase-spot-market-migration.sql: one row per person/place/day, and
// only totals of 3+ people ever come back.
export function logActivity(spotId: string, kind: "view" | "directions") {
  // A repeat today hits the primary key and is rejected, which is the point.
  void supabase.from("spot_activity").insert({ spot_id: spotId, kind }).then();
}

// series: people interested over the trailing week, one value per day, oldest first.
export type Quote = { spot_id: string; series: number[] };

export async function fetchMarket(): Promise<Quote[] | null> {
  const { data, error } = await supabase.rpc("spot_market");
  return error ? null : (data as Quote[]);
}
