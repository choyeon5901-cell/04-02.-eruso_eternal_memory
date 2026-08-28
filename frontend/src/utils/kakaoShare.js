/**
 * 카카오톡 공유 / 부의금(송금) 우회 연동
 *
 * - 부고보내기: Kakao.Share (피드) + 클립보드 복사는 호출측에서 병행
 * - 부의금: 공식 카카오페이 송금 API는 제휴 키 필요 → 현재는
 *   계좌 복사 + 카톡 공유(계좌 문구) 우회. 키/제휴 준비되면 sendKakaoRemittance 교체.
 *
 * env: REACT_APP_KAKAO_JS_KEY (없으면 REACT_APP_KAKAO_MAP_KEY 사용)
 */

const SDK_SRC = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js";

function getJsKey() {
  return (
    process.env.REACT_APP_KAKAO_JS_KEY ||
    process.env.REACT_APP_KAKAO_MAP_KEY ||
    ""
  ).trim();
}

let loadPromise = null;

function loadKakaoSdk() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.Kakao?.isInitialized?.()) return Promise.resolve(window.Kakao);
  if (window.Kakao && getJsKey()) {
    try {
      if (!window.Kakao.isInitialized()) window.Kakao.init(getJsKey());
      return Promise.resolve(window.Kakao);
    } catch {
      /* continue load */
    }
  }
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve, reject) => {
    const key = getJsKey();
    if (!key) {
      reject(new Error("KAKAO_JS_KEY_MISSING"));
      return;
    }

    const done = () => {
      try {
        if (!window.Kakao) throw new Error("Kakao SDK missing");
        if (!window.Kakao.isInitialized()) window.Kakao.init(key);
        resolve(window.Kakao);
      } catch (e) {
        reject(e);
      }
    };

    if (window.Kakao) {
      done();
      return;
    }

    const existing = document.querySelector(`script[src="${SDK_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", done);
      existing.addEventListener("error", () => reject(new Error("Kakao SDK load failed")));
      return;
    }

    const script = document.createElement("script");
    script.src = SDK_SRC;
    script.async = true;
    // integrity optional — CDN 버전이 바뀌면 깨질 수 있어 생략하고 crossOrigin만
    script.crossOrigin = "anonymous";
    script.onload = done;
    script.onerror = () => reject(new Error("Kakao SDK load failed"));
    document.head.appendChild(script);
  }).catch((err) => {
    loadPromise = null;
    throw err;
  });

  return loadPromise;
}

export async function copyToClipboard(text) {
  const { copyText } = await import("./clipboard");
  return copyText(text);
}

function mournerAccountBlock(mourner) {
  const label = [mourner?.relation, mourner?.name].filter(Boolean).join(" ");
  const bank = [
    mourner?.bank_name,
    mourner?.account_number,
    mourner?.account_holder ? `예금주 ${mourner.account_holder}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return { label, bank, text: [label, bank].filter(Boolean).join("\n") };
}

/**
 * 부고장 카카오톡 공유 (피드) — 참고 앱 카드 스타일
 * title: [장례식장] 故OO님의 모바일 부고장
 * description: 여기를 눌러 링크를 확인하세요.
 * image: 검정 배경 국화 + 애도 문구
 */
export async function shareFuneralNoticeToKakao({
  honorific,
  noticeUrl,
  funeralHallName,
  description,
  imageUrl,
  feedTitle,
}) {
  const title =
    feedTitle ||
    `[${funeralHallName || "추모관"}] ${(honorific || "故고인").replace(/\s+/g, "")}의 모바일 부고장`;
  const desc = (description || "여기를 눌러 링크를 확인하세요.").slice(0, 200);
  const link = {
    mobileWebUrl: noticeUrl,
    webUrl: noticeUrl,
  };
  const ogImage =
    imageUrl ||
    (typeof window !== "undefined"
      ? `${window.location.origin}/assets/bugo-kakao-share.jpg`
      : "");

  try {
    const Kakao = await loadKakaoSdk();
    await new Promise((resolve, reject) => {
      try {
        Kakao.Share.sendDefault({
          objectType: "feed",
          content: {
            title,
            description: desc,
            imageUrl: ogImage,
            imageWidth: 800,
            imageHeight: 400,
            link,
          },
          buttons: [
            {
              title: "부고장 보기",
              link,
            },
          ],
          serverCallbackArgs: {
            feature: "funeral_notice_share",
          },
        });
        window.setTimeout(resolve, 400);
      } catch (e) {
        reject(e);
      }
    });
    return { ok: true, via: "kakao" };
  } catch (e) {
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: desc,
          url: noticeUrl,
        });
        return { ok: true, via: "webshare" };
      } catch {
        /* cancelled */
      }
    }
    return { ok: false, via: "none", error: e?.message || String(e) };
  }
}

/**
 * 부의금 → 카톡 송금 우회
 * 1) 계좌 클립보드 복사
 * 2) 카톡으로 계좌 안내 메시지 공유 (수신자가 송금에 활용)
 * 향후: 카카오페이 송금/파트너 API 키 확보 시 이 함수 내부만 교체
 */
export async function sendCondolenceViaKakao({
  mourner,
  noticeUrl,
  deceasedName,
}) {
  const { label, bank, text } = mournerAccountBlock(mourner);
  if (!bank) {
    return { ok: false, copied: false, via: "none", error: "NO_ACCOUNT" };
  }

  const copied = await copyToClipboard(text);
  const body = [
    deceasedName ? `${deceasedName} 부의금 안내` : "부의금 안내",
    "",
    text,
    "",
    "계좌번호가 복사되었습니다.",
    "카카오톡 「송금」에서 위 계좌로 보내 주세요.",
    noticeUrl ? `부고장: ${noticeUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  // 향후 공식 송금 API 자리
  // if (process.env.REACT_APP_KAKAO_PAY_REMIT_ENABLED === "true") { ... }

  try {
    const Kakao = await loadKakaoSdk();
    const link = {
      mobileWebUrl: noticeUrl || window.location.href,
      webUrl: noticeUrl || window.location.href,
    };
    Kakao.Share.sendDefault({
      objectType: "text",
      text: body.slice(0, 200),
      link,
      buttonTitle: "부고장·계좌 보기",
    });
    return { ok: true, copied, via: "kakao", label };
  } catch (e) {
    // 우회 2: 시스템 공유
    if (navigator.share) {
      try {
        await navigator.share({ title: `${label} 부의금`, text: body });
        return { ok: true, copied, via: "webshare", label };
      } catch {
        /* user cancel */
      }
    }
    // 우회 3: 카카오톡 앱 실행 시도 (모바일)
    try {
      const ua = navigator.userAgent || "";
      if (/Android|iPhone|iPad/i.test(ua)) {
        window.location.href = "kakaotalk://";
      }
    } catch {
      /* ignore */
    }
    return {
      ok: copied,
      copied,
      via: copied ? "clipboard_only" : "none",
      label,
      error: e?.message || String(e),
    };
  }
}
