import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "~/supa-client";
import { shiftMonth, sum, type LedgerStatement } from "./ledger";

type Client = SupabaseClient<Database>;

const PAGE_SIZE = 1000;

const tripSelect = `
  trip_id, party_id, statement_id, trip_date, origin, destination,
  weight_ton, price_type, unit_price, fare, weighing_fee, memo,
  party:freight_parties!freight_trips_party_id_fkey!inner (name)
` as const;

// Supabase 는 한 번에 최대 1,000줄만 돌려준다. 합계가 조용히 틀리지 않도록 끝까지 읽는다.
const fetchAll = async <T>(
  getPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: Error | null }>,
) => {
  const rows: T[] = [];
  while (true) {
    const { data, error } = await getPage(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) return rows;
    rows.push(...data);
  }
};

interface Filter {
  month?: string | null;
  partyId?: number;
}

const monthRange = (month: string) => ({ from: `${month}-01`, before: `${shiftMonth(month, 1)}-01` });

export const getTrips = (
  client: Client,
  { month, partyId, onlyUnbilled = false }: Filter & { onlyUnbilled?: boolean } = {},
) =>
  fetchAll((from, to) => {
    let query = client.from("freight_trips").select(tripSelect);
    if (month) {
      const range = monthRange(month);
      query = query.gte("trip_date", range.from).lt("trip_date", range.before);
    }
    if (partyId !== undefined) query = query.eq("party_id", partyId);
    if (onlyUnbilled) query = query.is("statement_id", null);
    return query
      .order("trip_date", { ascending: false })
      .order("trip_id", { ascending: false })
      .range(from, to);
  });

export const getTripById = async (client: Client, { tripId }: { tripId: number }) => {
  const { data, error } = await client
    .from("freight_trips")
    .select(tripSelect)
    .eq("trip_id", tripId)
    .maybeSingle();
  if (error) throw error;
  return data;
};

export const getParties = (client: Client) =>
  fetchAll((from, to) =>
    client.from("freight_parties").select("party_id, name").order("name").order("party_id").range(from, to),
  );

export const getStatements = async (client: Client, { partyId }: { partyId?: number } = {}) => {
  const rows = await fetchAll((from, to) => {
    let query = client
      .from("freight_statement_balances")
      .select("statement_id, party_id, title, billed_on, vat_amount, billed, paid, adjusted, balance");
    if (partyId !== undefined) query = query.eq("party_id", partyId);
    return query.order("statement_id").range(from, to);
  });
  // 뷰의 칸은 타입에서 모두 null 가능으로 나오지만, 이 뷰는 빈 값을 만들지 않는다.
  return rows as LedgerStatement[];
};

export const getPayments = async (
  client: Client,
  { month, partyId, onlyUnmatched = false }: Filter & { onlyUnmatched?: boolean } = {},
) => {
  const rows = await fetchAll((from, to) => {
    let query = client
      .from("freight_payment_balances")
      .select("payment_id, party_id, paid_on, payer_name, amount, unmatched");
    if (month) {
      const range = monthRange(month);
      query = query.gte("paid_on", range.from).lt("paid_on", range.before);
    }
    if (partyId !== undefined) query = query.eq("party_id", partyId);
    if (onlyUnmatched) query = query.gt("unmatched", 0);
    return query
      .order("paid_on", { ascending: false })
      .order("payment_id", { ascending: false })
      .range(from, to);
  });
  return rows as {
    payment_id: number;
    party_id: number;
    paid_on: string;
    payer_name: string | null;
    amount: number;
    unmatched: number;
  }[];
};

export const getExpenses = (client: Client, { month }: Pick<Filter, "month"> = {}) =>
  fetchAll((from, to) => {
    let query = client
      .from("freight_expenses")
      .select("expense_id, spent_on, category, amount, vendor, memo");
    if (month) {
      const range = monthRange(month);
      query = query.gte("spent_on", range.from).lt("spent_on", range.before);
    }
    return query
      .order("spent_on", { ascending: false })
      .order("expense_id", { ascending: false })
      .range(from, to);
  });

export const getPaymentById = async (client: Client, { paymentId }: { paymentId: number }) => {
  const { data, error } = await client
    .from("freight_payments")
    .select(
      `
      payment_id, party_id, paid_on, amount, payer_name, memo,
      party:freight_parties!inner (name),
      allocations:freight_payment_allocations (statement_id, amount)
      `,
    )
    .eq("payment_id", paymentId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { ...data, unmatched: data.amount - sum(data.allocations, (allocation) => allocation.amount) };
};

export const getExpenseById = async (client: Client, { expenseId }: { expenseId: number }) => {
  const { data, error } = await client
    .from("freight_expenses")
    .select("expense_id, spent_on, category, amount, vendor, memo")
    .eq("expense_id", expenseId)
    .maybeSingle();
  if (error) throw error;
  return data;
};

export const getHistory = (client: Client, { month }: Pick<Filter, "month"> = {}) =>
  fetchAll((from, to) => {
    let query = client
      .from("freight_history")
      .select("history_id, table_name, action, old_row, new_row, changed_by, changed_at");
    if (month) {
      // DB 는 세계 표준시로 저장하므로 한국 시간의 달 경계를 알려준다.
      const range = monthRange(month);
      query = query
        .gte("changed_at", `${range.from}T00:00:00+09:00`)
        .lt("changed_at", `${range.before}T00:00:00+09:00`);
    }
    return query.order("changed_at", { ascending: false }).order("history_id").range(from, to);
  });

export const getProfileNames = async (client: Client, { profileIds }: { profileIds: string[] }) => {
  if (profileIds.length === 0) return [];
  const { data, error } = await client
    .from("profiles")
    .select("profile_id, name")
    .in("profile_id", profileIds);
  if (error) throw error;
  return data;
};
