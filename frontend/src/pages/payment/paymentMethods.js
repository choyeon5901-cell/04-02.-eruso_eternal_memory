/**
 * 결제수단 정의 — backend PG_PROVIDERS 와 동기화
 */

/** 계좌이체·무통장입금 입금 계좌 (backend BANK_TRANSFER_ACCOUNT 와 동일) */
export const BANK_TRANSFER_ACCOUNT = {
  bankName: "하나은행",
  accountNumber: "67091069551107",
  accountHolder: "이루소",
  get display() {
    return `${this.bankName} ${this.accountNumber}`;
  },
  get labelLine() {
    return `계좌이체: ${this.bankName} ${this.accountNumber}`;
  },
};

/** 허용 결제수단 */
export const ALLOWED_METHOD_CODES = new Set([
  "card",
  "easy_pay",
  "bank_transfer",
  "virtual_account",
  "phone",
  "points",
]);

export const PRIMARY_METHODS = [
  {
    code: "card",
    label: "신용카드",
    description: "국내 신용·체크카드",
  },
  {
    code: "easy_pay",
    label: "간편결제",
    description: "카카오페이·네이버페이·토스페이 등",
  },
  {
    code: "bank_transfer",
    label: "계좌이체",
    description: BANK_TRANSFER_ACCOUNT.labelLine,
    subtitle: BANK_TRANSFER_ACCOUNT.labelLine,
  },
  {
    code: "virtual_account",
    label: "무통장입금(가상계좌)",
    description: "입금 확인 후 이용권·포인트 활성화",
    subtitle: BANK_TRANSFER_ACCOUNT.labelLine,
  },
  {
    code: "phone",
    label: "휴대폰 소액결제",
    description: "휴대폰 소액결제",
  },
];

export const OTHER_METHODS = [
  {
    code: "points",
    label: "포인트 결제",
    subtitle: "보유 포인트로 결제 (1P = 1원)",
  },
];

export const ALL_METHODS = [...PRIMARY_METHODS, ...OTHER_METHODS];

/** 입금 대기(관리자 확인) 수단 */
export const BANK_METHODS = new Set(["bank_transfer", "virtual_account"]);
export const POINTS_METHOD = "points";
export const PHONE_METHOD = "phone";

export function isPointsMethod(code) {
  return code === POINTS_METHOD;
}

export function isPhoneMethod(code) {
  return String(code || "").toLowerCase() === PHONE_METHOD;
}

export function isAllowedMethod(code) {
  return ALLOWED_METHOD_CODES.has(String(code || "").toLowerCase());
}

/** 카드사/할부 UI — 하위 호환용 */
export const CARD_ISSUERS = [];
export const INSTALLMENTS = [{ value: "0", label: "일시불" }];

export function methodLabel(code) {
  const found = ALL_METHODS.find((m) => m.code === code);
  return found?.label || code || "결제수단";
}

export function isBankMethod(code) {
  return BANK_METHODS.has(String(code || "").toLowerCase());
}

export function normalizePaymentMethod(code, fallback = "bank_transfer") {
  const m = String(code || "").trim().toLowerCase();
  if (m === "mobile" || m === "mobile_phone") return "phone";
  if (m === "credit_card" || m === "credit") return "card";
  if (m === "easypay" || m === "간편결제" || m === "kakao" || m === "kakaopay" || m === "naverpay" || m === "tosspay") {
    return "easy_pay";
  }
  if (m === "va" || m === "무통장" || m === "무통장입금") return "virtual_account";
  if (isAllowedMethod(m)) return m;
  return fallback;
}
