import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "~/supa-client";
import { calculateFare } from "./ledger";
import type { ExpenseFormData, MatchFormData, PaymentFormData, TripFormData } from "./schema";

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

// 이 코드의 오류 문구는 우리가 만든 DB 함수가 적은 안내문이라 화면에 그대로 보여줘도 된다.
const RAISED_BY_FUNCTION = "P0001";
const FOREIGN_KEY_VIOLATION = "23503";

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
  if (error?.code === RAISED_BY_FUNCTION) return "matched";
  if (error) throw error;
  return deleted.length > 0 ? "ok" : "missing";
};

const toPaymentRow = (data: PaymentFormData) => ({
  paid_on: data.paidOn,
  amount: data.amount,
  payer_name: data.payerName || null,
  memo: data.memo || null,
});

export const hasSamePayment = async (client: Client, data: PaymentFormData) => {
  const { data: payments, error } = await client
    .from("freight_payments")
    .select("payment_id, party:freight_parties!inner (name)")
    .eq("party.name", data.partyName)
    .eq("paid_on", data.paidOn)
    .eq("amount", data.amount)
    .limit(1);
  if (error) throw error;
  return payments.length > 0;
};

export const createPayment = async (client: Client, data: PaymentFormData) => {
  const partyId = await getOrCreatePartyId(client, data.partyName);
  const { data: created, error } = await client
    .from("freight_payments")
    .insert({ ...toPaymentRow(data), party_id: partyId })
    .select("payment_id")
    .single();
  if (error) throw error;
  return created.payment_id;
};

export const updatePayment = async (
  client: Client,
  { paymentId, data, keepParty }: { paymentId: number; data: PaymentFormData; keepParty: boolean },
) => {
  const row = toPaymentRow(data);
  const { data: updated, error } = await client
    .from("freight_payments")
    .update(keepParty ? row : { ...row, party_id: await getOrCreatePartyId(client, data.partyName) })
    .eq("payment_id", paymentId)
    .select("payment_id");
  if (error?.code === FOREIGN_KEY_VIOLATION || error?.code === RAISED_BY_FUNCTION) return "matched";
  if (error) throw error;
  return updated.length > 0 ? "ok" : "missing";
};

export const deletePayment = async (client: Client, { paymentId }: { paymentId: number }) => {
  const { error } = await client.from("freight_payments").delete().eq("payment_id", paymentId);
  if (error?.code === RAISED_BY_FUNCTION) return "matched";
  if (error) throw error;
  return "ok";
};

const pickIds = (picks: string[], prefix: "trip" | "statement") =>
  picks.filter((pick) => pick.startsWith(`${prefix}-`)).map((pick) => Number(pick.slice(prefix.length + 1)));

// 여러 표를 함께 바꾸므로 DB 함수 하나로 처리한다. 중간에 실패하면 전부 취소된다.
export const matchPayment = async (
  client: Client,
  { paymentId, data }: { paymentId: number; data: MatchFormData },
) => {
  const { error } = await client.rpc("freight_match_payment", {
    p_payment_id: paymentId,
    p_trip_ids: pickIds(data.picks, "trip"),
    p_statement_ids: pickIds(data.picks, "statement"),
    p_with_vat: data.withVat,
    p_remainder: data.remainder,
    p_expected_total: data.expectedTotal,
  });
  if (error?.code === RAISED_BY_FUNCTION) return error.message;
  if (error) throw error;
  return null;
};

export const releaseStatement = async (client: Client, { statementId }: { statementId: number }) => {
  const { error } = await client.rpc("freight_release_statement", { p_statement_id: statementId });
  // 다른 화면에서 이미 풀었으면 원하던 결과와 같다.
  if (error && error.code !== RAISED_BY_FUNCTION) throw error;
};

const toExpenseRow = (data: ExpenseFormData) => ({
  spent_on: data.spentOn,
  category: data.category,
  amount: data.amount,
  vendor: data.vendor || null,
  memo: data.memo || null,
});

export const hasSameExpense = async (client: Client, data: ExpenseFormData) => {
  const { data: expenses, error } = await client
    .from("freight_expenses")
    .select("expense_id")
    .eq("spent_on", data.spentOn)
    .eq("category", data.category)
    .eq("amount", data.amount)
    .limit(1);
  if (error) throw error;
  return expenses.length > 0;
};

export const createExpense = async (client: Client, data: ExpenseFormData) => {
  const { error } = await client.from("freight_expenses").insert(toExpenseRow(data));
  if (error) throw error;
};

export const updateExpense = async (
  client: Client,
  { expenseId, data }: { expenseId: number; data: ExpenseFormData },
) => {
  const { data: updated, error } = await client
    .from("freight_expenses")
    .update(toExpenseRow(data))
    .eq("expense_id", expenseId)
    .select("expense_id");
  if (error) throw error;
  return updated.length > 0;
};

export const deleteExpense = async (client: Client, { expenseId }: { expenseId: number }) => {
  const { error } = await client.from("freight_expenses").delete().eq("expense_id", expenseId);
  if (error) throw error;
};
