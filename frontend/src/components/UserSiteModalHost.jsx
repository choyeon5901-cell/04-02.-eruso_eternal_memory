import { useEffect, useState } from "react";
import { getCurrentUser } from "../auth";
import { subscribeUserSiteModals } from "../utils/userSiteModalBus";
import { ConsultHistoryModal, ConsultModal } from "../pages/UserHomePage";

/** App 루트에 1회 마운트 — 이용신청·상담내역 모달 공유 */
export default function UserSiteModalHost() {
  const [user] = useState(() => getCurrentUser());
  const [showConsult, setShowConsult] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyPhone, setHistoryPhone] = useState("");

  useEffect(() => {
    return subscribeUserSiteModals(({ type, phone }) => {
      if (type === "consult") setShowConsult(true);
      if (type === "history") {
        setHistoryPhone(phone || user?.phone || "");
        setShowHistory(true);
      }
    });
  }, [user?.phone]);

  if (!showConsult && !showHistory) return null;

  return (
    <>
      {showConsult ? (
        <ConsultModal
          user={user}
          onClose={() => setShowConsult(false)}
          onDone={(phone) => {
            setShowConsult(false);
            setHistoryPhone(phone);
            setShowHistory(true);
          }}
        />
      ) : null}
      {showHistory ? (
        <ConsultHistoryModal
          user={user?.phone ? user : { ...user, phone: historyPhone }}
          onClose={() => setShowHistory(false)}
        />
      ) : null}
    </>
  );
}
