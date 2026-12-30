import { DateTime } from "luxon";

// 화면과 서버가 함께 쓰는 계산 규칙. DB 를 부르지 않으므로 어디서든 같은 결과가 나온다.

export const OVERDUE_DAYS = 30;

export const today = () => DateTime.now().setZone("Asia/Seoul").toISODate()!;

export const formatWon = (amount: number) => `${amount.toLocaleString("ko-KR")}원`;

export const formatDay = (date: string) => {
  const [, month, day] = date.split("-");
  return `${Number(month)}월 ${Number(day)}일`;
};

export const formatMonth = (month: string) => {
  const [year, monthOfYear] = month.split("-");
  return `${year}년 ${Number(monthOfYear)}월`;
};

export const isMonth = (value: string | null): value is string =>
  value !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export const shiftMonth = (month: string, amount: number) =>
  DateTime.fromISO(`${month}-01`).plus({ months: amount }).toFormat("yyyy-MM");

export const daysSince = (date: string, base: string) =>
  Math.max(0, Math.round((Date.parse(base) - Date.parse(date)) / 86_400_000));

// 소수 곱셈 오차를 피하려고 중량을 0.01톤 단위의 정수로 바꿔 계산한다.
export const calculateFare = (weightTon: number, unitPrice: number) =>
  Math.round((Math.round(weightTon * 100) * unitPrice) / 100);

export const sum = <T>(items: T[], pick: (item: T) => number) =>
  items.reduce((total, item) => total + pick(item), 0);

export interface LedgerTrip {
  trip_id: number;
  party_id: number;
  statement_id: number | null;
  trip_date: string;
  origin: string;
  destination: string;
  fare: number;
  weighing_fee: number;
  party: { name: string };
}

export interface LedgerStatement {
  statement_id: number;
  party_id: number;
  title: string;
  billed_on: string;
  vat_amount: number;
  billed: number;
  paid: number;
  adjusted: number;
  balance: number;
}

export const tripTotal = (trip: Pick<LedgerTrip, "fare" | "weighing_fee">) => trip.fare + trip.weighing_fee;

export type TripStatus = "unpaid" | "partial" | "overpaid" | "settled";

export const getTripStatus = (
  trip: Pick<LedgerTrip, "statement_id">,
  statements: Map<number, LedgerStatement>,
): TripStatus => {
  const statement = trip.statement_id === null ? undefined : statements.get(trip.statement_id);
  if (!statement) return "unpaid";
  if (statement.balance < 0) return "overpaid";
  if (statement.balance === 0) return "settled";
  return statement.paid + statement.adjusted > 0 ? "partial" : "unpaid";
};

export interface UnpaidItem {
  key: string;
  partyId: number;
  partyName: string;
  title: string;
  date: string;
  amount: number;
  to: string;
}

// 미수금 = 아직 청구 묶음에 넣지 않은 운송 + 다 받지 못한 청구 묶음. 오래된 것부터 보여준다.
export const getUnpaidItems = (
  trips: LedgerTrip[],
  statements: LedgerStatement[],
  partyNames: Map<number, string>,
): UnpaidItem[] => {
  const openTrips = trips
    .filter((trip) => trip.statement_id === null && tripTotal(trip) > 0)
    .map((trip) => ({
      key: `trip-${trip.trip_id}`,
      partyId: trip.party_id,
      partyName: trip.party.name,
      title: `${trip.origin} → ${trip.destination}`,
      date: trip.trip_date,
      amount: tripTotal(trip),
      to: `/freight/trips/${trip.trip_id}`,
    }));
  const openStatements = statements
    .filter((statement) => statement.balance > 0)
    .map((statement) => ({
      key: `statement-${statement.statement_id}`,
      partyId: statement.party_id,
      partyName: partyNames.get(statement.party_id) ?? "",
      title: statement.title,
      date: statement.billed_on,
      amount: statement.balance,
      to: `/freight/parties/${statement.party_id}`,
    }));
  return [...openTrips, ...openStatements].sort((a, b) => a.date.localeCompare(b.date));
};

export interface MatchCandidate {
  key: string;
  title: string;
  date: string;
  fare: number; // 부가세를 붙일 수 있는 돈
  extra: number; // 계근비, 지난 청구에서 남은 돈
}

export const ROUNDING_LIMIT = 1000;

export const getVat = (candidate: Pick<MatchCandidate, "fare">) => Math.round(candidate.fare * 0.1);

export const getMatchTotal = (candidates: MatchCandidate[], withVat: boolean) =>
  sum(candidates, (candidate) => candidate.fare + candidate.extra + (withVat ? getVat(candidate) : 0));

export const getMatchCandidates = (trips: LedgerTrip[], statements: LedgerStatement[]): MatchCandidate[] =>
  [
    ...statements
      .filter((statement) => statement.balance > 0)
      .map((statement) => ({
        key: `statement-${statement.statement_id}`,
        title: `${statement.title} 남은 돈`,
        date: statement.billed_on,
        fare: 0,
        extra: statement.balance,
      })),
    ...trips
      .filter((trip) => trip.statement_id === null && tripTotal(trip) > 0)
      .map((trip) => ({
        key: `trip-${trip.trip_id}`,
        title: `${trip.origin} → ${trip.destination}`,
        date: trip.trip_date,
        fare: trip.fare,
        extra: trip.weighing_fee,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));

// 조합 수가 2배씩 늘어나므로 오래된 것부터 14건까지만 따져 본다 (2^14 = 16,384가지).
const SUGGESTION_LIMIT = 14;

// 입금액과 가장 가까운 조합을 찾아 미리 골라 둔다. 최종 확인은 사람이 한다.
export const suggestMatch = (candidates: MatchCandidate[], amount: number) => {
  const pool = candidates.slice(0, SUGGESTION_LIMIT);
  let best: { gap: number; withVat: boolean; keys: string[] } | null = null;
  for (const withVat of [false, true]) {
    for (let mask = 1; mask < 1 << pool.length; mask++) {
      const picked = pool.filter((_, index) => mask & (1 << index));
      const gap = Math.abs(getMatchTotal(picked, withVat) - amount);
      if (gap <= ROUNDING_LIMIT && (best === null || gap < best.gap)) {
        best = { gap, withVat, keys: picked.map((candidate) => candidate.key) };
      }
    }
  }
  return best;
};

export interface MonthSummary {
  month: string;
  tripCount: number;
  fare: number;
  expense: number;
  received: number;
}

// 운송, 비용, 입금을 각자의 날짜가 속한 달에 더한다. 최근 달부터 보여준다.
export const getMonthSummaries = (
  trips: Pick<LedgerTrip, "trip_date" | "fare">[],
  expenses: { spent_on: string; amount: number }[],
  payments: { paid_on: string; amount: number }[],
): MonthSummary[] => {
  const months = new Map<string, MonthSummary>();
  const getMonth = (date: string) => {
    const month = date.slice(0, 7);
    const summary = months.get(month) ?? { month, tripCount: 0, fare: 0, expense: 0, received: 0 };
    months.set(month, summary);
    return summary;
  };
  for (const trip of trips) {
    const summary = getMonth(trip.trip_date);
    summary.tripCount += 1;
    summary.fare += trip.fare;
  }
  for (const expense of expenses) getMonth(expense.spent_on).expense += expense.amount;
  for (const payment of payments) getMonth(payment.paid_on).received += payment.amount;
  return [...months.values()].sort((a, b) => b.month.localeCompare(a.month));
};

export const formatMoment = (timestamp: string) =>
  DateTime.fromISO(timestamp, { zone: "Asia/Seoul" }).toFormat("M월 d일 HH:mm");
