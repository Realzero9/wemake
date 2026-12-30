import { Form } from "react-router";
import type { PaymentFieldErrors } from "../schema";
import { DuplicateWarning, PartyField, SaveButton, TextField, useFormFields } from "./form-fields";

interface PaymentFormProps {
  initialValues: { paidOn: string; partyName: string; amount: string; payerName: string; memo: string };
  partyNames: string[];
  fieldErrors?: PaymentFieldErrors;
  isMatched?: boolean;
  isDuplicate?: boolean;
  submitLabel: string;
}

export function PaymentForm({
  initialValues,
  partyNames,
  fieldErrors,
  isMatched = false,
  isDuplicate = false,
  submitLabel,
}: PaymentFormProps) {
  const { getField } = useFormFields(initialValues, fieldErrors);
  return (
    <Form method="post" className="space-y-4">
      <div className="space-y-3 rounded-2xl bg-white p-4 lg:p-6">
        <TextField {...getField("paidOn")} label="입금 날짜" type="date" required />
        <PartyField {...getField("partyName")} label="목상" partyNames={partyNames} readOnly={isMatched} />
        <TextField {...getField("amount")} label="금액" isMoney required readOnly={isMatched} />
        <TextField
          {...getField("payerName")}
          label="보낸 사람"
          maxLength={60}
          placeholder="목상과 다를 때만"
        />
        <TextField {...getField("memo")} label="메모" maxLength={500} placeholder="없으면 비워두기" />
      </div>
      {isDuplicate && <DuplicateWarning kind="입금이" />}
      <SaveButton label={submitLabel} />
    </Form>
  );
}
