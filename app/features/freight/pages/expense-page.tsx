import { data as respond, redirect } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/expense-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import { ExpenseForm } from "../components/expense-form";
import { ConfirmButton } from "../components/form-fields";
import { ErrorText } from "../components/ledger-ui";
import { deleteExpense, updateExpense } from "../mutations";
import { getExpenseById } from "../queries";
import { expenseFormSchema } from "../schema";

export const meta: Route.MetaFunction = () => [{ title: "비용 고치기 | The NamYoon" }];

const paramsSchema = z.object({ expenseId: z.coerce.number().int().positive() });

const getExpenseOr404 = async (client: Parameters<typeof getExpenseById>[0], params: unknown) => {
  const parsed = paramsSchema.safeParse(params);
  const expense = parsed.success ? await getExpenseById(client, parsed.data) : null;
  if (!expense) throw respond(null, { status: 404 });
  return expense;
};

export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  return { expense: await getExpenseOr404(client, params) };
};

export const action = async ({ request, params }: Route.ActionArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const expense = await getExpenseOr404(client, params);
  const expenseId = expense.expense_id;
  const formData = await request.formData();
  if (formData.get("intent") === "delete") {
    await deleteExpense(client, { expenseId });
    return redirect(`/freight/history?view=expenses&month=${expense.spent_on.slice(0, 7)}&notice=deleted`);
  }
  const { success, data, error } = expenseFormSchema.safeParse(Object.fromEntries(formData));
  if (!success) return { fieldErrors: error.flatten().fieldErrors };
  if (!(await updateExpense(client, { expenseId, data }))) return { message: "이미 지워진 비용이에요." };
  return redirect(`/freight/history?view=expenses&month=${data.spentOn.slice(0, 7)}&notice=updated`);
};

export default function ExpensePage({ loaderData, actionData }: Route.ComponentProps) {
  const { expense } = loaderData;
  return (
    <div className="space-y-4 lg:max-w-2xl">
      <h1 className="px-1 text-2xl font-bold">비용 고치기</h1>
      {actionData && "message" in actionData && <ErrorText>{actionData.message}</ErrorText>}
      <ExpenseForm
        initialValues={{
          spentOn: expense.spent_on,
          category: expense.category,
          amount: expense.amount.toLocaleString("ko-KR"),
          vendor: expense.vendor ?? "",
          memo: expense.memo ?? "",
        }}
        fieldErrors={actionData && "fieldErrors" in actionData ? actionData.fieldErrors : undefined}
        submitLabel="고친 내용 저장"
      />
      <ConfirmButton
        intent="delete"
        label="지우기"
        question="이 비용을 지울까요?"
        confirmLabel="네, 지울게요"
      />
    </div>
  );
}
