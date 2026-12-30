import { data as respond, Link, redirect } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/payment-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import { ConfirmButton } from "../components/form-fields";
import { Card, ErrorText, Notice, ReleasedNotice, SummaryLine } from "../components/ledger-ui";
import { PaymentForm } from "../components/payment-form";
import { getReleaseDetail, NOTICES, RELEASE_PROMPT } from "../constants";
import { formatWon } from "../ledger";
import { deletePayment, releaseStatement, updatePayment } from "../mutations";
import { getParties, getPaymentById, getStatements } from "../queries";
import { paymentFormSchema } from "../schema";

export const meta: Route.MetaFunction = () => [{ title: "입금 고치기 | The NamYoon" }];

const paramsSchema = z.object({ paymentId: z.coerce.number().int().positive() });

const getPaymentOr404 = async (client: Parameters<typeof getPaymentById>[0], params: unknown) => {
  const parsed = paramsSchema.safeParse(params);
  const payment = parsed.success ? await getPaymentById(client, parsed.data) : null;
  if (!payment) throw respond(null, { status: 404 });
  return payment;
};

export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const payment = await getPaymentOr404(client, params);
  const [parties, statements] = await Promise.all([
    getParties(client),
    getStatements(client, { partyId: payment.party_id }),
  ]);
  const matched = payment.allocations.flatMap((allocation) => {
    const statement = statements.find((candidate) => candidate.statement_id === allocation.statement_id);
    return statement ? [{ ...statement, amount: allocation.amount }] : [];
  });
  const { searchParams } = new URL(request.url);
  const notice = NOTICES[searchParams.get("notice") ?? ""] ?? null;
  return {
    payment,
    matched,
    partyNames: parties.map((party) => party.name),
    notice,
    isReleased: searchParams.get("notice") === "released",
    isEditing: searchParams.get("edit") === "yes",
  };
};

const MATCHED_MESSAGE =
  "운송과 맞춘 입금이라 목상과 금액을 바꾸거나 지울 수 없어요. 맞추기를 먼저 풀어 주세요.";

export const action = async ({ request, params }: Route.ActionArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const payment = await getPaymentOr404(client, params);
  const paymentId = payment.payment_id;
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "delete") {
    const result = await deletePayment(client, { paymentId });
    if (result === "matched") return { message: MATCHED_MESSAGE };
    return redirect("/freight/payments?notice=deleted");
  }
  if (intent === "release") {
    const statementId = Number(formData.get("statementId"));
    // 이 입금과 맞춘 묶음만 풀 수 있다.
    if (payment.allocations.some((allocation) => allocation.statement_id === statementId)) {
      await releaseStatement(client, { statementId });
    }
    return redirect(`/freight/payments/${paymentId}?notice=released`);
  }

  const { success, data, error } = paymentFormSchema.safeParse(Object.fromEntries(formData));
  if (!success) return { fieldErrors: error.flatten().fieldErrors };
  const result = await updatePayment(client, {
    paymentId,
    data,
    keepParty: data.partyName === payment.party.name,
  });
  if (result === "matched") return { message: MATCHED_MESSAGE };
  if (result === "missing") return { message: "이미 지워진 입금이에요." };
  return redirect(`/freight/payments/${paymentId}?notice=updated`);
};

export default function PaymentPage({ loaderData, actionData }: Route.ComponentProps) {
  const { payment, matched, partyNames, notice, isReleased, isEditing } = loaderData;
  const isMatched = matched.length > 0;
  return (
    <div className="space-y-4 lg:max-w-4xl">
      {notice && <Notice>{notice}</Notice>}
      {isReleased && !isMatched && <ReleasedNotice />}
      <h1 className="flex justify-between gap-3 px-1 text-2xl font-bold">
        <span>{payment.party.name} 입금</span>
        <span className="whitespace-nowrap tabular-nums">{formatWon(payment.amount)}</span>
      </h1>
      {payment.unmatched > 0 && (
        <Link
          to={`/freight/payments/${payment.payment_id}/match`}
          className="flex min-h-16 items-center justify-center rounded-2xl bg-[#F7C600] px-3 text-center text-xl font-bold"
        >
          {isMatched
            ? `남은 ${formatWon(payment.unmatched)} 맞추기`
            : isReleased
              ? "운송과 다시 맞추기"
              : "운송과 맞추기"}
        </Link>
      )}
      {matched.map((statement) => (
        <Card key={statement.statement_id} className="space-y-3">
          <div>
            <h2 className="mb-1 font-bold">{statement.title}</h2>
            <SummaryLine label="청구한 돈" amount={statement.billed} />
            <SummaryLine label="이 입금에서 받은 돈" amount={statement.amount} />
            {statement.paid !== statement.amount && (
              <SummaryLine label="다른 입금에서 받은 돈" amount={statement.paid - statement.amount} />
            )}
            {statement.adjusted !== 0 && <SummaryLine label="빼고 받은 돈" amount={statement.adjusted} />}
            <SummaryLine
              label={statement.balance < 0 ? "더 받은 돈" : "못 받은 돈"}
              amount={Math.abs(statement.balance)}
              strong
              tone={statement.balance === 0 ? "good" : "warn"}
            />
          </div>
          <ConfirmButton
            intent="release"
            {...RELEASE_PROMPT}
            detail={getReleaseDetail({
              isShared: statement.paid !== statement.amount,
              adjusted: statement.adjusted,
            })}
            hidden={{ statementId: statement.statement_id }}
          />
        </Card>
      ))}
      {/* 고치는 칸은 필요할 때만 펼친다 */}
      <details key={payment.payment_id} open={isEditing || actionData !== undefined} className="space-y-4">
        <summary className="flex min-h-13 cursor-pointer items-center justify-center rounded-2xl border-2 border-[#0B5F3F] bg-white font-semibold text-[#0B5F3F]">
          입금 내용 고치기
        </summary>
        <div className="space-y-4 pt-4">
          {isMatched && <p className="px-1">목상과 금액은 맞추기를 푼 뒤에 고칠 수 있어요.</p>}
          {actionData && "message" in actionData && <ErrorText>{actionData.message}</ErrorText>}
          <PaymentForm
            key={`${payment.payment_id}-${isMatched}`}
            initialValues={{
              paidOn: payment.paid_on,
              partyName: payment.party.name,
              amount: payment.amount.toLocaleString("ko-KR"),
              payerName: payment.payer_name ?? "",
              memo: payment.memo ?? "",
            }}
            partyNames={partyNames}
            fieldErrors={actionData && "fieldErrors" in actionData ? actionData.fieldErrors : undefined}
            isMatched={isMatched}
            submitLabel="고친 내용 저장"
          />
          {!isMatched && (
            <ConfirmButton
              intent="delete"
              label="지우기"
              question="이 입금을 지울까요?"
              confirmLabel="네, 지울게요"
            />
          )}
        </div>
      </details>
    </div>
  );
}
