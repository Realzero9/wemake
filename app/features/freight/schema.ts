import { z } from "zod";

const requiredText = (label: string) =>
  z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(1, `${label} 칸을 채워 주세요.`).max(60, `${label} 칸이 너무 길어요.`));

const money = (label: string) =>
  z
    .string()
    .transform((value) => value.replace(/[,\s]/g, ""))
    .pipe(z.string().regex(/^\d{0,10}$/, `${label} 칸에는 숫자만 적어 주세요.`))
    .transform((value) => Number(value || 0));

// 브라우저의 검사는 건너뛸 수 있으므로 서버에서 다시 검사한다.
export const tripFormSchema = z
  .object({
    tripDate: z.string().date("날짜를 확인해 주세요."),
    partyName: requiredText("목상"),
    origin: requiredText("출발"),
    destination: requiredText("도착"),
    priceType: z.enum(["per_ton", "fixed"]),
    weightTon: z
      .string()
      .trim()
      .regex(/^(\d{1,4}(\.\d{1,2})?)?$/, "중량은 25.46처럼 소수 둘째 자리까지 적어 주세요.")
      .transform((value) => (Number(value) > 0 ? Number(value) : null)),
    price: money("금액"),
    weighingFee: money("계근비"),
    memo: z.string().trim().max(500, "메모가 너무 길어요."),
  })
  .superRefine((data, context) => {
    if (data.price === 0) {
      context.addIssue({ code: "custom", path: ["price"], message: "금액을 적어 주세요." });
    }
    if (data.priceType === "per_ton" && data.weightTon === null) {
      context.addIssue({ code: "custom", path: ["weightTon"], message: "중량을 적어 주세요." });
    }
  });

export type TripFormData = z.output<typeof tripFormSchema>;
export type TripFieldErrors = Partial<Record<keyof TripFormData, string[]>>;
