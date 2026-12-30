import { redirect } from "react-router";
import type { Route } from "./+types/expenses-page";
import { getLoggedInUserId } from "~/features/users/queries";
import { makeSSRClient } from "~/supa-client";
import { ExpenseForm } from "../components/expense-form";
import { EmptyText, ExpenseRow, RowList } from "../components/ledger-ui";
import { formatWon, sum, today } from "../ledger";
import { createExpense, hasSameExpense } from "../mutations";
import { getExpenses } from "../queries";
import { expenseFormSchema } from "../schema";

export const meta: Route.MetaFunction = () => [{ title: "비용 | The NamYoon" }];

export const loader = async ({ request }: Route.LoaderArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const currentDay = today();
  return { today: currentDay, expenses: await getExpenses(client, { month: currentDay.slice(0, 7) }) };
};

export const action = async ({ request }: Route.ActionArgs) => {
  const { client } = makeSSRClient(request);
  await getLoggedInUserId(client);
  const formData = await request.formData();
  const { success, data, error } = expenseFormSchema.safeParse(Object.fromEntries(formData));
  if (!success) return { fieldErrors: error.flatten().fieldErrors, isDuplicate: false };
  if (formData.get("confirmDuplicate") !== "yes" && (await hasSameExpense(client, data))) {
    return { fieldErrors: undefined, isDuplicate: true };
  }
  await createExpense(client, data);
  return redirect(`/freight/history?view=expenses&month=${data.spentOn.slice(0, 7)}&notice=saved`);
};

export default function ExpensesPage({ loaderData, actionData }: Route.ComponentProps) {
  const { expenses } = loaderData;
  return (
    <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
      <section className="space-y-4">
        <h1 className="px-1 text-2xl font-bold">비용 적기</h1>
        <ExpenseForm
          initialValues={{ spentOn: loaderData.today, category: "fuel", amount: "", vendor: "", memo: "" }}
          fieldErrors={actionData?.fieldErrors}
          isDuplicate={actionData?.isDuplicate}
          submitLabel="저장"
        />
      </section>
      <section className="space-y-4">
        <h2 className="flex justify-between gap-3 px-1 text-xl font-semibold lg:text-2xl">
          <span>이번 달 비용</span>
          <span className="whitespace-nowrap tabular-nums">
            {formatWon(sum(expenses, (expense) => expense.amount))}
          </span>
        </h2>
        <RowList>
          {expenses.map((expense) => (
            <ExpenseRow key={expense.expense_id} expense={expense} />
          ))}
        </RowList>
        {expenses.length === 0 && <EmptyText>이번 달에는 비용이 없어요.</EmptyText>}
      </section>
    </div>
  );
}
