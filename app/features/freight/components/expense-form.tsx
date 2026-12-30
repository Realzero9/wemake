import { Form } from "react-router";
import { EXPENSE_CATEGORIES } from "../constants";
import type { ExpenseFieldErrors } from "../schema";
import { ChoiceField, DuplicateWarning, SaveButton, TextField, useFormFields } from "./form-fields";

interface ExpenseFormProps {
  initialValues: { spentOn: string; category: string; amount: string; vendor: string; memo: string };
  fieldErrors?: ExpenseFieldErrors;
  isDuplicate?: boolean;
  submitLabel: string;
}

export function ExpenseForm({
  initialValues,
  fieldErrors,
  isDuplicate = false,
  submitLabel,
}: ExpenseFormProps) {
  const { getField } = useFormFields(initialValues, fieldErrors);
  return (
    <Form method="post" className="space-y-4">
      <div className="space-y-3 rounded-2xl bg-white p-4 lg:p-6">
        <ChoiceField
          {...getField("category")}
          label="비용 종류"
          options={Object.entries(EXPENSE_CATEGORIES)}
          className="grid-cols-3"
        />
        <TextField {...getField("spentOn")} label="날짜" type="date" required />
        <TextField {...getField("amount")} label="금액" isMoney required />
        <TextField {...getField("vendor")} label="쓴 곳" maxLength={60} placeholder="없으면 비워두기" />
        <TextField {...getField("memo")} label="메모" maxLength={500} placeholder="없으면 비워두기" />
      </div>
      {isDuplicate && <DuplicateWarning kind="비용이" />}
      <SaveButton label={submitLabel} />
    </Form>
  );
}
