import { Link } from "react-router";
import type { Route } from "./+types/freight-home-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import { Card, SummaryLine } from "../components/ledger-ui";
import { formatWon, getUnpaidItems, sum, today } from "../ledger";
import { getExpenses, getParties, getStatements, getTrips } from "../queries";

export const meta: Route.MetaFunction = () => [{ title: "운송장부 | The NamYoon" }];

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const month = today().slice(0, 7);
  const [monthTrips, expenses, openTrips, statements, parties] = await Promise.all([
    getTrips(client, { month }),
    getExpenses(client, { month }),
    getTrips(client, { onlyUnbilled: true }),
    getStatements(client),
    getParties(client),
  ]);
  const unpaid = getUnpaidItems(
    openTrips,
    statements,
    new Map(parties.map((party) => [party.party_id, party.name])),
  );
  const owedByParty = parties
    .map((party) => ({
      partyId: party.party_id,
      name: party.name,
      amount: sum(
        unpaid.filter((item) => item.partyId === party.party_id),
        (item) => item.amount,
      ),
    }))
    .filter((party) => party.amount > 0);
  return {
    unpaidTotal: sum(unpaid, (item) => item.amount),
    monthFare: sum(monthTrips, (trip) => trip.fare),
    monthExpense: sum(expenses, (expense) => expense.amount),
    owedByParty,
  };
};

export default function FreightHomePage({ loaderData }: Route.ComponentProps) {
  const { unpaidTotal, monthFare, monthExpense, owedByParty } = loaderData;
  return (
    <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
      <div className="space-y-4">
        <Card>
          <h1 className="text-[#46554D]">아직 못 받은 돈</h1>
          <p className="mb-3 border-b border-[#DCE2DE] pb-3 text-4xl font-bold tabular-nums">
            {formatWon(unpaidTotal)}
          </p>
          <SummaryLine label="이번 달 운송료" amount={monthFare} />
          <SummaryLine label="이번 달 비용" amount={monthExpense} />
        </Card>
        <Link
          to="/freight/trips/new"
          className="flex min-h-16 items-center justify-center rounded-2xl bg-[#F7C600] text-xl font-bold"
        >
          운송 기록하기
        </Link>
      </div>
      {owedByParty.length > 0 && (
        <div className="space-y-4">
          <h2 className="px-1 pt-2 lg:pt-0 text-xl font-semibold">목상별 못 받은 돈</h2>
          <Card className="divide-y divide-[#DCE2DE] py-0">
            {owedByParty.map((party) => (
              <Link
                key={party.partyId}
                to={`/freight/parties/${party.partyId}`}
                className="flex min-h-14 items-center justify-between gap-3"
              >
                <span>{party.name}</span>
                <strong className="whitespace-nowrap tabular-nums">{formatWon(party.amount)}</strong>
              </Link>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}
