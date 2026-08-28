/**
 * src/utils/payment.js
 * Toss payment_session → 웹 체크아웃 URL / 딥링크 confirm 파싱
 */
import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";
import client from "../api/client";
import { APP_SCHEME, WebUrls } from "../config/env";

/** 앱 플랜 id → API plan_code */
export function toPlanCode(planId) {
  const map = {
    free: "FREE",
    preserve: "PRESERVE",
    share: "SHARE",
    eternal: "ETERNAL",
  };
  const key = String(planId || "").toLowerCase();
  return map[key] || String(planId || "").toUpperCase();
}

/** payment_session → 웹 결제 페이지 URL (쿼리로 세션 전달) */
export function buildCheckoutUrl(kind, session, extras = {}) {
  const base =
    kind === "points" ? WebUrls.payPoints : WebUrls.paySubscription;
  const success =
    kind === "points" ? `${APP_SCHEME}://payment/points` : `${APP_SCHEME}://payment`;
  const fail = `${success}?fail=1`;

  const q = new URLSearchParams({
    clientKey: session.client_key || "",
    orderId:   session.order_id || extras.order_id || "",
    amount:    String(session.amount ?? extras.amount ?? ""),
    orderName: session.order_name || extras.order_name || "",
    customerName:  session.customer_name || "",
    customerEmail: session.customer_email || "",
    successUrl: session.success_url || success,
    failUrl:    session.fail_url || fail,
    appReturn:  success,
  });
  return `${base}?${q.toString()}`;
}

/**
 * Android: 웹 체크아웃 열고 딥링크 복귀 시 URL 반환
 * @returns {{ type: string, url?: string }}
 */
export async function openCheckout(kind, session, extras = {}) {
  const payUrl = buildCheckoutUrl(kind, session, extras);
  const returnUrl =
    kind === "points" ? `${APP_SCHEME}://payment/points` : `${APP_SCHEME}://payment`;
  return WebBrowser.openAuthSessionAsync(payUrl, returnUrl);
}

/** eruso://payment?... 쿼리 파싱 */
export function parsePaymentReturnUrl(url) {
  if (!url || typeof url !== "string") return null;
  try {
    const normalized = url.replace(`${APP_SCHEME}://`, "https://eruso.app/");
    const u = new URL(normalized);
    const fail = u.searchParams.get("fail");
    if (fail === "1") return { fail: true };

    const paymentKey =
      u.searchParams.get("paymentKey") ||
      u.searchParams.get("payment_key");
    const orderId =
      u.searchParams.get("orderId") ||
      u.searchParams.get("order_id");
    const amountRaw =
      u.searchParams.get("amount") ||
      u.searchParams.get("amount_krw");
    const amount = amountRaw != null ? Number(amountRaw) : NaN;

    if (!paymentKey || !orderId || !Number.isFinite(amount)) return null;
    return { fail: false, paymentKey, orderId, amount };
  } catch {
    return null;
  }
}

export async function confirmSubscriptionPayment({ paymentKey, orderId, amount }) {
  return client.post("/v1/me/subscription/confirm", {
    order_id: orderId,
    payment_key: paymentKey,
    amount,
  });
}

export async function confirmPointsPayment({ paymentKey, orderId, amount }) {
  return client.post("/v1/me/points/charge/confirm", {
    order_id: orderId,
    payment_key: paymentKey,
    amount,
  });
}

/** iOS: 외부 브라우저로 웹 구매 페이지 (링크 안내, IAP 대체) */
export function openWebPurchase(kind) {
  const url = kind === "points" ? WebUrls.points : WebUrls.pricing;
  return Linking.openURL(url);
}
