import { useState } from "react";
import { AdminButton } from "./admin";
import ColumbariumInternmentLedger from "./ColumbariumInternmentLedger";
import ColumbariumSlotLedger from "./ColumbariumSlotLedger";

/**
 * 이력대장 — 추모관 기준 / 안치실 기준
 */
export default function InternmentLedgerHub() {
  const [scope, setScope] = useState("room");
  return (
    <>
      <div className="admin-room-view-tabs" role="tablist" aria-label="이력대장 구분">
        <AdminButton
          type="button"
          variant={scope === "room" ? "gold" : "secondary"}
          onClick={() => setScope("room")}
        >
          추모관 이력대장
        </AdminButton>
        <AdminButton
          type="button"
          variant={scope === "slot" ? "gold" : "secondary"}
          onClick={() => setScope("slot")}
        >
          안치실 이력대장
        </AdminButton>
      </div>
      {scope === "slot" ? <ColumbariumSlotLedger /> : <ColumbariumInternmentLedger />}
    </>
  );
}
