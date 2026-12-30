export const EXPENSE_CATEGORIES = {
  fuel: "유류비",
  parts: "부품",
  repair: "정비",
  insurance_tax: "보험·세금",
  urea: "요소수",
  other: "기타",
} as const;

export type ExpenseCategory = keyof typeof EXPENSE_CATEGORIES;

export const EXPENSE_CATEGORY_KEYS = Object.keys(EXPENSE_CATEGORIES) as [
  ExpenseCategory,
  ...ExpenseCategory[],
];

export const getExpenseLabel = (category: string) =>
  EXPENSE_CATEGORIES[category as ExpenseCategory] ?? EXPENSE_CATEGORIES.other;

// 입금과 고른 운송의 금액이 다를 때 남는 돈을 어떻게 적을지. DB 함수 freight_match_payment 와 같은 값이다.
export const REMAINDERS = ["exact", "round", "unpaid", "carry", "forklift", "repair", "other"] as const;

export type Remainder = (typeof REMAINDERS)[number];

export const RELEASE_PROMPT = {
  label: "맞추기 풀기",
  question: "맞추기를 풀까요?",
  confirmLabel: "네, 풀게요",
};

export const NOTICES: Record<string, string> = {
  saved: "저장했어요.",
  updated: "고쳤어요.",
  deleted: "지웠어요.",
  matched: "입금을 맞췄어요.",
};

export const getReleaseDetail = ({ isShared, adjusted }: { isShared: boolean; adjusted: number }) =>
  [
    isShared && "같이 맞춘 운송과 입금이 모두 풀려요.",
    adjusted !== 0 && "빼고 받은 돈은 다시 맞출 때 새로 골라야 해요.",
    "적어둔 운송과 입금은 그대로 남아요.",
  ]
    .filter(Boolean)
    .join(" ");
