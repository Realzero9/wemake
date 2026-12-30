import { Link } from "react-router";
import type { Route } from "./+types/history-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import {
  Card,
  EmptyText,
  ExpenseRow,
  LedgerRow,
  Notice,
  PaymentRow,
  RowList,
  SummaryCard,
  SummaryLine,
  TabLink,
  TripRow,
  UnpaidRow,
} from "../components/ledger-ui";
import { describeHistory } from "../change-log";
import { NOTICES } from "../constants";
import {
  daysSince,
  formatMoment,
  formatMonth,
  getMonthSummaries,
  formatWon,
  getUnpaidItems,
  isMonth,
  OVERDUE_DAYS,
  shiftMonth,
  sum,
  today,
} from "../ledger";
import {
  getExpenses,
  getHistory,
  getParties,
  getPayments,
  getProfileNames,
  getStatements,
  getTrips,
} from "../queries";

export const meta: Route.MetaFunction = () => [{ title: "운송 내역 | The NamYoon" }];

const views = [
  { value: "all", label: "전체" },
  { value: "trips", label: "운송" },
  { value: "payments", label: "입금" },
  { value: "expenses", label: "비용" },
  { value: "parties", label: "목상별" },
  { value: "unpaid", label: "미수금" },
  { value: "months", label: "월별" },
  { value: "changes", label: "기록" },
] as const;

type View = (typeof views)[number]["value"];

// 달을 골라서 보는 화면
const monthlyViews: View[] = ["all", "trips", "payments", "expenses", "changes"];
// 화면마다 필요한 표만 읽는다
const tripViews: View[] = ["all", "trips", "parties", "unpaid", "months"];
const statementViews: View[] = ["all", "trips", "parties", "unpaid"];
const paymentViews: View[] = ["all", "payments", "unpaid", "months"];
const expenseViews: View[] = ["all", "expenses", "months"];

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const { searchParams } = new URL(request.url);
  const view = views.find(({ value }) => value === searchParams.get("view"))?.value ?? "all";
  const monthParam = searchParams.get("month");
  const currentDay = today();
  // month=all 이면 전체 기간, 없거나 잘못된 값이면 이번 달
  const month = monthParam === "all" ? null : isMonth(monthParam) ? monthParam : currentDay.slice(0, 7);
  const notice = NOTICES[searchParams.get("notice") ?? ""] ?? null;
  const filter = { month: monthlyViews.includes(view) ? month : null };
  const needsUnpaid = view === "parties" || view === "unpaid";

  const [trips, statements, parties, payments, expenses, history] = await Promise.all([
    tripViews.includes(view) ? getTrips(client, { ...filter, onlyUnbilled: needsUnpaid }) : [],
    statementViews.includes(view) ? getStatements(client) : [],
    getParties(client),
    paymentViews.includes(view) ? getPayments(client, { ...filter, onlyUnmatched: view === "unpaid" }) : [],
    expenseViews.includes(view) ? getExpenses(client, filter) : [],
    view === "changes" ? getHistory(client, filter) : [],
  ]);
  const changes = describeHistory(history, new Map(parties.map((party) => [party.party_id, party.name])));
  const profileIds = [...new Set(changes.flatMap((change) => change.changedBy ?? []))];
  const profiles = await getProfileNames(client, { profileIds });
  return {
    view,
    month,
    notice,
    currentDay,
    trips,
    statements,
    parties,
    payments,
    expenses,
    changes,
    profiles,
  };
};

export default function HistoryPage({ loaderData }: Route.ComponentProps) {
  const {
    view,
    month,
    notice,
    currentDay,
    trips,
    statements,
    parties,
    payments,
    expenses,
    changes,
    profiles,
  } = loaderData;
  const statementsById = new Map(statements.map((statement) => [statement.statement_id, statement]));
  const partyNames = new Map(parties.map((party) => [party.party_id, party.name]));
  const monthQuery = month ?? "all";
  const linkTo = (nextView: string, nextMonth = monthQuery) =>
    `/freight/history?view=${nextView}&month=${nextMonth}`;
  const hasMonth = monthlyViews.includes(view);
  const profileNames = new Map(profiles.map((profile) => [profile.profile_id, profile.name]));
  const months = view === "months" ? getMonthSummaries(trips, expenses, payments) : [];
  const unpaid = view !== "parties" && view !== "unpaid" ? [] : getUnpaidItems(trips, statements, partyNames);
  const overdue = unpaid.filter((item) => daysSince(item.date, currentDay) >= OVERDUE_DAYS);
  const unmatched = sum(payments, (payment) => Math.max(0, payment.unmatched));
  const fare = sum(trips, (trip) => trip.fare);
  const expenseTotal = sum(expenses, (expense) => expense.amount);

  const entries =
    view !== "all"
      ? []
      : [
          ...trips.map((trip) => ({
            key: `trip-${trip.trip_id}`,
            date: trip.trip_date,
            row: <TripRow trip={trip} statements={statementsById} prefix="운송 " />,
          })),
          ...payments.map((payment) => ({
            key: `payment-${payment.payment_id}`,
            date: payment.paid_on,
            row: (
              <PaymentRow
                payment={payment}
                partyName={partyNames.get(payment.party_id) ?? ""}
                prefix="입금 "
              />
            ),
          })),
          ...expenses.map((expense) => ({
            key: `expense-${expense.expense_id}`,
            date: expense.spent_on,
            row: <ExpenseRow expense={expense} prefix="비용 " />,
          })),
        ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-4">
      <h1 className="px-1 text-2xl font-bold">내역</h1>
      {notice && <Notice>{notice}</Notice>}
      <div className="space-y-4">
        <nav aria-label="내역 종류" className="grid grid-cols-4 gap-2 lg:flex">
          {views.map(({ value, label }) => (
            <TabLink key={value} to={linkTo(value)} isActive={value === view}>
              {label}
            </TabLink>
          ))}
        </nav>
        {hasMonth && (
          <nav aria-label="기간" className="flex items-center gap-2 lg:max-w-xl">
            {month && (
              <TabLink to={linkTo(view, shiftMonth(month, -1))} isActive={false}>
                이전
              </TabLink>
            )}
            <strong className="flex-1 text-center">{month ? formatMonth(month) : "전체 기간"}</strong>
            {month && (
              <TabLink to={linkTo(view, shiftMonth(month, 1))} isActive={false}>
                다음
              </TabLink>
            )}
            {month ? (
              <TabLink to={linkTo(view, "all")} isActive={false}>
                전체 기간
              </TabLink>
            ) : (
              <TabLink to={linkTo(view, currentDay.slice(0, 7))} isActive={false}>
                이번 달
              </TabLink>
            )}
          </nav>
        )}
      </div>

      {view === "all" && (
        <>
          <SummaryCard>
            <SummaryLine label={`운송료 ${trips.length}건`} amount={fare} />
            <SummaryLine label={`비용 ${expenses.length}건`} amount={expenseTotal} />
            <SummaryLine label="운송료에서 비용을 뺀 돈" amount={fare - expenseTotal} strong />
            <SummaryLine label="통장에 들어온 돈" amount={sum(payments, (payment) => payment.amount)} />
          </SummaryCard>
          <RowList>
            {entries.map((entry) => (
              <div key={entry.key}>{entry.row}</div>
            ))}
          </RowList>
          {entries.length === 0 && <EmptyText>이 기간에는 내역이 없어요.</EmptyText>}
        </>
      )}

      {view === "trips" && (
        <>
          <RowList>
            {trips.map((trip) => (
              <TripRow key={trip.trip_id} trip={trip} statements={statementsById} />
            ))}
          </RowList>
          {trips.length === 0 && <EmptyText>이 기간에는 운송이 없어요.</EmptyText>}
        </>
      )}

      {view === "payments" && (
        <>
          <SummaryCard>
            <SummaryLine
              label={`입금 ${payments.length}건`}
              amount={sum(payments, (payment) => payment.amount)}
              strong
            />
            <SummaryLine
              label="아직 맞추지 않은 돈"
              amount={unmatched}
              tone={unmatched > 0 ? "warn" : undefined}
            />
          </SummaryCard>
          <RowList>
            {payments.map((payment) => (
              <PaymentRow
                key={payment.payment_id}
                payment={payment}
                partyName={partyNames.get(payment.party_id) ?? ""}
              />
            ))}
          </RowList>
          {payments.length === 0 && <EmptyText>이 기간에는 입금이 없어요.</EmptyText>}
        </>
      )}

      {view === "expenses" && (
        <>
          <SummaryCard>
            <SummaryLine label={`비용 ${expenses.length}건`} amount={expenseTotal} strong />
          </SummaryCard>
          <RowList>
            {expenses.map((expense) => (
              <ExpenseRow key={expense.expense_id} expense={expense} />
            ))}
          </RowList>
          {expenses.length === 0 && <EmptyText>이 기간에는 비용이 없어요.</EmptyText>}
        </>
      )}

      {view === "parties" && (
        <>
          <RowList>
            {parties.map((party) => {
              const owed = sum(
                unpaid.filter((item) => item.partyId === party.party_id),
                (item) => item.amount,
              );
              return (
                <LedgerRow
                  key={party.party_id}
                  to={`/freight/parties/${party.party_id}`}
                  title={party.name}
                  amount={formatWon(owed)}
                  detail="누르면 자세히 보여요"
                  status={owed > 0 ? "못 받은 돈" : "못 받은 돈 없음"}
                  tone={owed > 0 ? "warn" : "good"}
                />
              );
            })}
          </RowList>
          {parties.length === 0 && <EmptyText>아직 목상이 없어요. 운송을 적으면 자동으로 생겨요.</EmptyText>}
        </>
      )}

      {view === "unpaid" && (
        <>
          <SummaryCard>
            <SummaryLine
              label={`못 받은 돈 ${unpaid.length}건`}
              amount={sum(unpaid, (item) => item.amount)}
              strong
              tone={unpaid.length > 0 ? "warn" : "good"}
            />
            <SummaryLine
              label={`그중 ${OVERDUE_DAYS}일 넘은 것 ${overdue.length}건`}
              amount={sum(overdue, (item) => item.amount)}
            />
            {unmatched > 0 && <SummaryLine label="아직 맞추지 않은 입금" amount={unmatched} />}
          </SummaryCard>
          <RowList>
            {unpaid.map((item) => (
              <UnpaidRow key={item.key} item={item} today={currentDay} />
            ))}
          </RowList>
          {unpaid.length === 0 && <EmptyText>못 받은 돈이 없어요.</EmptyText>}
        </>
      )}

      {view === "months" && (
        <>
          <RowList>
            {months.map((summary) => (
              <Link key={summary.month} to={linkTo("all", summary.month)} className="block">
                <SummaryCard title={formatMonth(summary.month)}>
                  <SummaryLine label={`운송료 ${summary.tripCount}건`} amount={summary.fare} />
                  <SummaryLine label="비용" amount={summary.expense} />
                  <SummaryLine label="비용을 뺀 돈" amount={summary.fare - summary.expense} strong />
                  <SummaryLine label="들어온 돈" amount={summary.received} />
                </SummaryCard>
              </Link>
            ))}
          </RowList>
          {months.length === 0 && <EmptyText>아직 내역이 없어요.</EmptyText>}
        </>
      )}

      {view === "changes" && (
        <>
          <RowList>
            {changes.map((change) => (
              <Card key={change.key}>
                <p className="flex justify-between gap-3">
                  <strong className="whitespace-nowrap">{change.action}</strong>
                  <span className="text-right text-base text-[#46554D]">
                    {formatMoment(change.changedAt)} ·{" "}
                    {change.changedBy
                      ? (profileNames.get(change.changedBy) ?? "알 수 없음")
                      : "Supabase에서 직접"}
                  </span>
                </p>
                <p>{change.title}</p>
                {change.changes.map(({ label, before, after }) => (
                  <p key={label} className="text-base">
                    {label}: <del className="text-[#46554D]">{before}</del> → <strong>{after}</strong>
                  </p>
                ))}
              </Card>
            ))}
          </RowList>
          {changes.length === 0 && <EmptyText>이 기간에는 고치거나 지운 기록이 없어요.</EmptyText>}
        </>
      )}
    </div>
  );
}
