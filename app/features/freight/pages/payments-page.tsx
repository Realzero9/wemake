import { redirect } from "react-router";
import type { Route } from "./+types/payments-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import { EmptyText, Notice, PaymentRow, RowList } from "../components/ledger-ui";
import { PaymentForm } from "../components/payment-form";
import { NOTICES } from "../constants";
import { today } from "../ledger";
import { createPayment, hasSamePayment } from "../mutations";
import { getParties, getPayments } from "../queries";
import { paymentFormSchema } from "../schema";

export const meta: Route.MetaFunction = () => [{ title: "입금 | The NamYoon" }];

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const [parties, unmatchedPayments] = await Promise.all([
    getParties(client),
    getPayments(client, { onlyUnmatched: true }),
  ]);
  const notice = NOTICES[new URL(request.url).searchParams.get("notice") ?? ""] ?? null;
  return { today: today(), parties, unmatchedPayments, notice };
};

export const action = async ({ request }: Route.ActionArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const formData = await request.formData();
  const { success, data, error } = paymentFormSchema.safeParse(Object.fromEntries(formData));
  if (!success) return { fieldErrors: error.flatten().fieldErrors, isDuplicate: false };
  if (formData.get("confirmDuplicate") !== "yes" && (await hasSamePayment(client, data))) {
    return { fieldErrors: undefined, isDuplicate: true };
  }
  const paymentId = await createPayment(client, data);
  return redirect(`/freight/payments/${paymentId}/match`);
};

export default function PaymentsPage({ loaderData, actionData }: Route.ComponentProps) {
  const { parties, unmatchedPayments, notice } = loaderData;
  const partyNames = new Map(parties.map((party) => [party.party_id, party.name]));
  return (
    <div className="space-y-4">
      {notice && <Notice>{notice}</Notice>}
      <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
        <section className="space-y-4">
          <h1 className="px-1 text-2xl font-bold">입금 적기</h1>
          <PaymentForm
            initialValues={{ paidOn: loaderData.today, partyName: "", amount: "", payerName: "", memo: "" }}
            partyNames={parties.map((party) => party.name)}
            fieldErrors={actionData?.fieldErrors}
            isDuplicate={actionData?.isDuplicate}
            submitLabel="저장하고 운송과 맞추기"
          />
        </section>
        <section className="space-y-4">
          <h2 className="px-1 text-xl font-semibold lg:text-2xl">아직 맞추지 않은 입금</h2>
          <RowList>
            {unmatchedPayments.map((payment) => (
              <PaymentRow
                key={payment.payment_id}
                payment={payment}
                partyName={partyNames.get(payment.party_id) ?? ""}
              />
            ))}
          </RowList>
          {unmatchedPayments.length === 0 && <EmptyText>모두 맞췄어요.</EmptyText>}
        </section>
      </div>
    </div>
  );
}
