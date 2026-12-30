import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "~/supa-client";
import { calculateFare } from "./ledger";
import type { TripFormData } from "./schema";

type Client = SupabaseClient<Database>;

const toTripRow = (data: TripFormData) => ({
  trip_date: data.tripDate,
  origin: data.origin,
  destination: data.destination,
  price_type: data.priceType,
  weight_ton: data.weightTon,
  unit_price: data.priceType === "per_ton" ? data.price : null,
  fare: data.priceType === "per_ton" ? calculateFare(data.weightTon ?? 0, data.price) : data.price,
  weighing_fee: data.weighingFee,
  memo: data.memo || null,
});

// 처음 보는 목상이면 만들고, 이미 있으면 그 목상을 쓴다.
const getOrCreatePartyId = async (client: Client, name: string) => {
  const { error: insertError } = await client
    .from("freight_parties")
    .upsert({ name }, { onConflict: "name", ignoreDuplicates: true });
  if (insertError) throw insertError;
  const { data, error } = await client.from("freight_parties").select("party_id").eq("name", name).single();
  if (error) throw error;
  return data.party_id;
};

export const hasSameTrip = async (client: Client, data: TripFormData) => {
  const row = toTripRow(data);
  const { data: trips, error } = await client
    .from("freight_trips")
    .select("trip_id, party:freight_parties!freight_trips_party_id_fkey!inner (name)")
    .eq("party.name", data.partyName)
    .eq("trip_date", row.trip_date)
    .eq("origin", row.origin)
    .eq("destination", row.destination)
    .eq("fare", row.fare)
    .limit(1);
  if (error) throw error;
  return trips.length > 0;
};

export const createTrip = async (client: Client, data: TripFormData) => {
  const partyId = await getOrCreatePartyId(client, data.partyName);
  const { error } = await client.from("freight_trips").insert({ ...toTripRow(data), party_id: partyId });
  if (error) throw error;
};

const FOREIGN_KEY_VIOLATION = "23503";
const RAISED_BY_TRIGGER = "P0001";

export const updateTrip = async (
  client: Client,
  { tripId, data, keepParty }: { tripId: number; data: TripFormData; keepParty: boolean },
) => {
  const row = toTripRow(data);
  const { data: updated, error } = await client
    .from("freight_trips")
    .update(keepParty ? row : { ...row, party_id: await getOrCreatePartyId(client, data.partyName) })
    .eq("trip_id", tripId)
    .select("trip_id");
  // 고치는 사이에 다른 화면에서 입금과 맞췄다면 DB 가 목상 변경을 막는다.
  if (error?.code === FOREIGN_KEY_VIOLATION) return "matched";
  if (error) throw error;
  return updated.length > 0 ? "ok" : "missing";
};

export const deleteTrip = async (client: Client, { tripId }: { tripId: number }) => {
  const { data: deleted, error } = await client
    .from("freight_trips")
    .delete()
    .eq("trip_id", tripId)
    .select("trip_id");
  if (error?.code === RAISED_BY_TRIGGER) return "matched";
  if (error) throw error;
  return deleted.length > 0 ? "ok" : "missing";
};
