import { useCallback, useEffect, useMemo, useState, Fragment } from "react";
import { AdminButton, AdminEmptyState, AdminErrorBanner } from "./admin";
import InternmentReasonModal, { InternmentKindModal } from "./InternmentReasonModal";
import {
  assignColumbariumSlot,
  clearColumbariumSlot,
  getColumbariumLayout,
} from "../api/memorialRoomApi";
import { memorialRoomTitle } from "../utils/memorialRoomTitle";

const ZONES = ["A", "B", "C"];
const FLOORS = ["1", "2", "3"];
const FACILITY_KEY = "sejong-columbarium";
const FACILITY_NAME = "세종봉안당";

function isInterned(room) {
  return Boolean(
    room?.columbarium_name &&
      room?.columbarium_zone &&
      room?.columbarium_floor &&
      room?.columbarium_row != null &&
      room?.columbarium_col != null
  );
}

function internmentText(room) {
  if (!isInterned(room)) return "미안치";
  return (
    room.columbarium_slot_label ||
    `${room.columbarium_zone}${room.columbarium_floor} ${room.columbarium_row}행 ${room.columbarium_col}열`
  );
}

function cellLabel(cell) {
  if (!cell?.occupied) return cell?.cell_code || "";
  const name = memorialRoomTitle(cell, cell.memorial_room_id ? `#${cell.memorial_room_id}` : "");
  return name.length > 6 ? `${name.slice(0, 5)}…` : name;
}

/**
 * 관리자 — 세종봉안당 배치 등록·관리
 * @param {{ rooms: Array, onRoomsNeedRefresh?: () => void }} props
 */
export default function ColumbariumAdminPanel({ rooms = [], onRoomsNeedRefresh }) {
  const [zone, setZone] = useState("A");
  const [floor, setFloor] = useState("1");
  const [layout, setLayout] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null); // cell
  const [working, setWorking] = useState(false);
  const [roomQuery, setRoomQuery] = useState("");
  const [pickRoomId, setPickRoomId] = useState("");
  const [pickPublic, setPickPublic] = useState(true);
  const [changeReason, setChangeReason] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [arriveReason, setArriveReason] = useState("");
  const [reasonModal, setReasonModal] = useState(null); // kind | leave | arrive | intern | other | dispose | null
  const [moveKind, setMoveKind] = useState(""); // same | other | dispose
  const [destFacility, setDestFacility] = useState("");
  const [leaveTarget, setLeaveTarget] = useState(null);
  const [transferFrom, setTransferFrom] = useState(null);
  const [destZone, setDestZone] = useState("A");
  const [destFloor, setDestFloor] = useState("1");
  const [destRow, setDestRow] = useState(1);
  const [destCol, setDestCol] = useState(1);

  const cols = layout?.cols || 10;
  const rows = layout?.rows || 6;

  const loadLayout = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await getColumbariumLayout({
        zone,
        floor,
        facility_key: FACILITY_KEY,
        facility_name: FACILITY_NAME,
        strict: true,
      });
      setLayout(data);
    } catch (err) {
      setError(err.response?.data?.detail || err.message || "배치도를 불러오지 못했습니다.");
      setLayout(null);
    } finally {
      setLoading(false);
    }
  }, [zone, floor]);

  useEffect(() => {
    loadLayout();
    setSelected((cur) => (transferFrom ? cur : null));
  }, [loadLayout, transferFrom]);

  const cellsByPos = useMemo(() => {
    const map = new Map();
    (layout?.cells || []).forEach((c) => map.set(`${c.row}-${c.col}`, c));
    return map;
  }, [layout]);

  const assignedIds = useMemo(() => {
    const ids = new Set();
    (rooms || []).forEach((r) => {
      if (isInterned(r)) ids.add(Number(r.id));
    });
    return ids;
  }, [rooms]);

  const roomOptions = useMemo(() => {
    const q = roomQuery.trim().toLowerCase();
    return (rooms || [])
      .filter((r) => {
        if (!q) return true;
        const hay = [
          r.id,
          r.title,
          r.deceased_name,
          r.memorial_name,
          r.owner_name,
          r.owner_login_id,
          internmentText(r),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => Number(isInterned(a)) - Number(isInterned(b)) || a.id - b.id);
  }, [rooms, roomQuery]);

  const handleSelectCell = (cell) => {
    if (transferFrom) {
      setSelected(cell);
      setDestZone(zone);
      setDestFloor(floor);
      setDestRow(cell.row);
      setDestCol(cell.col);
      return;
    }
    const movingId =
      pickRoomId ||
      (selected?.occupied && selected.memorial_room_id
        ? String(selected.memorial_room_id)
        : "");
    setSelected(cell);
    setDestZone(zone);
    setDestFloor(floor);
    setDestRow(cell.row);
    setDestCol(cell.col);
    if (cell?.occupied) {
      setPickRoomId(String(cell.memorial_room_id || ""));
      setPickPublic(!!cell.is_public);
    } else if (movingId) {
      setPickRoomId(movingId);
    }
  };

  const startTransfer = () => {
    if (!selected?.occupied || !pickRoomId) {
      alert("이전할 고인(안치된 칸)을 먼저 선택하세요.");
      return;
    }
    const picked = (rooms || []).find((x) => Number(x.id) === Number(pickRoomId));
    setLeaveTarget({
      roomId: Number(pickRoomId),
      name: memorialRoomTitle(picked || selected, `#${pickRoomId}`),
      fromLabel: internmentText(picked) !== "미안치" ? internmentText(picked) : `${zone}동 ${floor}층 ${selected.row}행 ${selected.col}열`,
      fromZone: zone,
      fromFloor: floor,
      fromRow: Number(selected.row),
      fromCol: Number(selected.col),
    });
    setMoveKind("");
    setDestFacility("");
    setLeaveReason("");
    setChangeReason("");
    setReasonModal("kind");
  };

  const cancelTransfer = () => {
    setTransferFrom(null);
    setLeaveTarget(null);
    setMoveKind("");
    setDestFacility("");
    setLeaveReason("");
    setArriveReason("");
    setChangeReason("");
    setReasonModal(null);
  };

  const applyMoveKind = () => {
    if (!leaveTarget || !moveKind) return;
    if (moveKind === "same") {
      setTransferFrom(leaveTarget);
      setLeaveReason("");
      setReasonModal("leave");
      return;
    }
    setChangeReason("");
    setDestFacility("");
    setReasonModal(moveKind === "other" ? "other" : "dispose");
  };

  const finishLeaveOut = async () => {
    const target = leaveTarget || transferFrom;
    const reason = changeReason.trim();
    if (!target || !reason) {
      alert("변경사유를 입력하세요.");
      return;
    }
    if (moveKind === "other" && !destFacility.trim()) {
      alert("타 이전할 봉안당명을 입력하세요.");
      return;
    }
    setWorking(true);
    try {
      await clearColumbariumSlot({
        memorial_room_id: Number(target.roomId),
        reason,
        move_kind: moveKind,
        dest_facility: destFacility.trim() || undefined,
      });
      cancelTransfer();
      await loadLayout();
      onRoomsNeedRefresh?.();
      setSelected(null);
    } catch (err) {
      alert(err.response?.data?.detail || "안치실 이전에 실패했습니다.");
    } finally {
      setWorking(false);
    }
  };

  const submitMove = async (arriveNote) => {
    const z = destZone || zone;
    const f = destFloor || floor;
    const r = Number(destRow);
    const c = Number(destCol);
    if (!r || !c) {
      alert("이전할 안치실(행·열)을 입력하세요.");
      return;
    }
    setWorking(true);
    try {
      await assignColumbariumSlot({
        memorial_room_id: Number(transferFrom.roomId),
        zone: z,
        floor: f,
        row: r,
        col: c,
        facility_name: FACILITY_NAME,
        columbarium_kind: "봉안당",
        leave_reason: leaveReason.trim(),
        arrive_reason: arriveNote.trim(),
      });
      cancelTransfer();
      setZone(z);
      setFloor(f);
      await loadLayout();
      onRoomsNeedRefresh?.();
      setSelected(null);
    } catch (err) {
      alert(err.response?.data?.detail || "안치실 이전에 실패했습니다.");
    } finally {
      setWorking(false);
    }
  };

  const handleAssign = async () => {
    if (transferFrom) {
      if (!destRow || !destCol) {
        alert("이전할 안치실을 입력하세요.");
        return;
      }
      const sameSlot =
        String(destZone) === String(transferFrom.fromZone) &&
        String(destFloor) === String(transferFrom.fromFloor) &&
        Number(destRow) === Number(transferFrom.fromRow) &&
        Number(destCol) === Number(transferFrom.fromCol);
      if (sameSlot) {
        alert("이전할 안치실이 출발과 같습니다. 도착 칸을 선택하거나 동·층·행·열을 바꾸세요.");
        return;
      }
      setArriveReason("");
      setReasonModal("arrive");
      return;
    }
    if (!pickRoomId) {
      alert("등록할 추모관을 선택하세요.");
      return;
    }
    const z = destZone || zone;
    const f = destFloor || floor;
    const r = Number(destRow);
    const c = Number(destCol);
    if (!r || !c) {
      alert("안치실 행·열을 입력하세요.");
      return;
    }
    setReasonModal("intern");
  };

  const finishIntern = async () => {
    const reason = changeReason.trim();
    if (!reason) {
      alert("변경사유를 입력하세요.");
      return;
    }
    setWorking(true);
    try {
      await assignColumbariumSlot({
        memorial_room_id: Number(pickRoomId),
        zone: destZone || zone,
        floor: destFloor || floor,
        row: Number(destRow),
        col: Number(destCol),
        facility_name: FACILITY_NAME,
        columbarium_kind: "봉안당",
        reason,
      });
      setChangeReason("");
      setReasonModal(null);
      setZone(destZone || zone);
      setFloor(destFloor || floor);
      await loadLayout();
      onRoomsNeedRefresh?.();
      setSelected(null);
    } catch (err) {
      alert(err.response?.data?.detail || "안치 등록에 실패했습니다.");
    } finally {
      setWorking(false);
    }
  };

  const occupiedCount = layout?.occupied_on_page ?? 0;
  const availableCount = cols * rows - occupiedCount;

  return (
    <div className="columb-admin">
      <div className="columb-admin__toolbar">
        <div className="columb-admin__tabs">
          {ZONES.map((z) => (
            <AdminButton
              key={z}
              type="button"
              variant={zone === z ? "gold" : "secondary"}
              onClick={() => setZone(z)}
            >
              {z}동
            </AdminButton>
          ))}
        </div>
        <div className="columb-admin__tabs">
          {FLOORS.map((f) => (
            <AdminButton
              key={f}
              type="button"
              variant={floor === f ? "gold" : "secondary"}
              onClick={() => setFloor(f)}
            >
              {f}층
            </AdminButton>
          ))}
        </div>
        <div className="columb-admin__legend">
          <span className="columb-admin__swatch columb-admin__swatch--public" /> 공개
          <span className="columb-admin__swatch columb-admin__swatch--private" /> 비공개
          <span className="columb-admin__swatch columb-admin__swatch--free" /> 분양가능
          <span className="columb-admin__swatch columb-admin__swatch--selected" /> 선택됨
        </div>
        <AdminButton type="button" variant="secondary" onClick={loadLayout} disabled={loading}>
          새로고침
        </AdminButton>
        {selected ? (
          <AdminButton type="button" variant="secondary" onClick={() => setSelected(null)}>
            선택 해제
          </AdminButton>
        ) : null}
      </div>

      {error ? <AdminErrorBanner message={error} /> : null}

      <p className="columb-admin__hint">
        {FACILITY_NAME} 배치도 · {zone}동 {floor}층 · 안치 {occupiedCount} · 분양가능{" "}
        {availableCount}
        <span>
          {" "}
          — 안치실 이전: 이전 → 구분(동이전/타이전/폐기) → 동이전은 도착 안치실 입력 후 저장, 타이전·폐기는 이 칸을 비웁니다.
        </span>
      </p>

      {loading && !layout ? (
        <AdminEmptyState title="배치도 불러오는 중..." />
      ) : (
        <div className="columb-admin__body">
          <div className="columb-admin__grid-wrap">
            <div
              className="columb-admin__grid"
              style={{
                gridTemplateColumns: `36px repeat(${cols}, minmax(52px, 1fr))`,
              }}
            >
              <div className="columb-admin__corner" />
              {Array.from({ length: cols }, (_, i) => (
                <div key={`h-${i}`} className="columb-admin__col-head">
                  {i + 1}
                </div>
              ))}
              {Array.from({ length: rows }, (_, ri) => (
                <Fragment key={`row-${ri}`}>
                  <div className="columb-admin__row-head">
                    {ri + 1}행
                  </div>
                  {Array.from({ length: cols }, (_, ci) => {
                    const cell = cellsByPos.get(`${ri + 1}-${ci + 1}`) || {
                      row: ri + 1,
                      col: ci + 1,
                      occupied: false,
                      cell_code: `${String(ri + 1).padStart(2, "0")}${String(ci + 1).padStart(2, "0")}`,
                    };
                    const isDest =
                      destZone === zone &&
                      destFloor === floor &&
                      destRow === cell.row &&
                      destCol === cell.col;
                    const isSel =
                      (selected &&
                        selected.row === cell.row &&
                        selected.col === cell.col) ||
                      isDest;
                    let tone = "free";
                    if (cell.occupied) {
                      tone = cell.is_public ? "public" : "private";
                    }
                    return (
                      <button
                        key={`c-${ri}-${ci}`}
                        type="button"
                        className={[
                          "columb-admin__cell",
                          `columb-admin__cell--${tone}`,
                          isSel ? "is-selected" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onClick={() => handleSelectCell(cell)}
                        title={
                          cell.occupied
                            ? `${memorialRoomTitle(cell)} (#${cell.memorial_room_id})`
                            : `분양가능 ${cell.cell_code}`
                        }
                      >
                        <span className="columb-admin__cell-main">{cellLabel(cell)}</span>
                        {cell.occupied ? (
                          <span className="columb-admin__cell-sub">
                            {cell.is_public ? "공개" : "비공개"}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </Fragment>
              ))}
            </div>
          </div>

          <aside className="columb-admin__side">
            {!selected && !transferFrom ? (
              <div className="columb-admin__side-empty">
                칸을 선택하면 등록·관리할 수 있습니다.
              </div>
            ) : (
              <>
                <h3 className="columb-admin__side-title">
                  {transferFrom
                    ? `${destZone}동 ${destFloor}층 · ${destRow}행 ${destCol}열`
                    : `${zone}동 ${floor}층 · ${selected.row}행 ${selected.col}열`}
                  <span className="columb-admin__side-code">
                    {transferFrom
                      ? `${String(destRow).padStart(2, "0")}${String(destCol).padStart(2, "0")}`
                      : (selected.cell_code ||
                        `${String(selected.row).padStart(2, "0")}${String(selected.col).padStart(2, "0")}`)}
                  </span>
                </h3>

                {transferFrom ? (
                  <div className="columb-admin__side-meta">
                    <p>
                      <strong>{transferFrom.name}</strong> 동이전 중
                    </p>
                    <p>출발 {transferFrom.fromLabel}</p>
                    <p>
                      도착 {destZone}동 {destFloor}층 {destRow}행 {destCol}열 — 이전할 안치실을 칸 클릭 또는 아래 입력
                    </p>
                  </div>
                ) : selected.occupied ? (
                  <div className="columb-admin__side-meta">
                    <p>
                      <strong>{memorialRoomTitle(selected)}</strong>
                    </p>
                    <p>추모관 ID #{selected.memorial_room_id}</p>
                    <p>{selected.is_public ? "공개" : "비공개"}</p>
                  </div>
                ) : (
                  <p className="columb-admin__side-meta">분양가능 — 추모관을 배정하세요.</p>
                )}

                {!transferFrom ? (
                  <>
                    <label className="columb-admin__field">
                      추모관 검색
                      <input
                        value={roomQuery}
                        onChange={(e) => setRoomQuery(e.target.value)}
                        placeholder="이름·ID·소유자"
                      />
                    </label>
                    <label className="columb-admin__field">
                      추모관 선택
                      <select
                        value={pickRoomId}
                        onChange={(e) => setPickRoomId(e.target.value)}
                      >
                        <option value="">선택…</option>
                        {roomOptions.map((r) => {
                          const already = assignedIds.has(Number(r.id)) &&
                            Number(r.id) !== Number(selected.memorial_room_id);
                          return (
                            <option key={r.id} value={r.id}>
                              #{r.id} {memorialRoomTitle(r)} ({internmentText(r)})
                              {already ? " · 다른 칸" : ""}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                  </>
                ) : null}

                <div className="columb-admin__dest">
                  <label className="columb-admin__field">
                    동
                    <select value={destZone} onChange={(e) => setDestZone(e.target.value)}>
                      {ZONES.map((z) => (
                        <option key={z} value={z}>{z}동</option>
                      ))}
                    </select>
                  </label>
                  <label className="columb-admin__field">
                    층
                    <select value={destFloor} onChange={(e) => setDestFloor(e.target.value)}>
                      {FLOORS.map((f) => (
                        <option key={f} value={f}>{f}층</option>
                      ))}
                    </select>
                  </label>
                  <label className="columb-admin__field">
                    행
                    <input
                      type="number"
                      min={1}
                      max={rows}
                      value={destRow}
                      onChange={(e) => setDestRow(Number(e.target.value) || 1)}
                    />
                  </label>
                  <label className="columb-admin__field">
                    열
                    <input
                      type="number"
                      min={1}
                      max={cols}
                      value={destCol}
                      onChange={(e) => setDestCol(Number(e.target.value) || 1)}
                    />
                  </label>
                </div>

                <div className="columb-admin__side-actions">
                  {transferFrom ? (
                    <>
                      <AdminButton
                        type="button"
                        variant="gold"
                        disabled={working}
                        onClick={handleAssign}
                      >
                        저장
                      </AdminButton>
                      <AdminButton type="button" variant="secondary" disabled={working} onClick={cancelTransfer}>
                        이전 취소
                      </AdminButton>
                    </>
                  ) : selected.occupied ? (
                    <AdminButton type="button" variant="gold" disabled={working} onClick={startTransfer}>
                      이전
                    </AdminButton>
                  ) : (
                    <AdminButton
                      type="button"
                      variant="gold"
                      disabled={working || !pickRoomId}
                      onClick={handleAssign}
                    >
                      이 칸에 안치
                    </AdminButton>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {reasonModal === "kind" && leaveTarget ? (
        <InternmentKindModal
          title={`${leaveTarget.name} — 이전 구분`}
          hint={`${leaveTarget.fromLabel} · 행정처리는 끝난 상태로 기록합니다. 구분코드를 선택하세요.`}
          value={moveKind}
          onChange={setMoveKind}
          onSubmit={applyMoveKind}
          onClose={cancelTransfer}
        />
      ) : null}
      {reasonModal === "leave" && transferFrom ? (
        <InternmentReasonModal
          title={`${transferFrom.name} 동이전 — 출발 변경사유`}
          hint={`${transferFrom.fromLabel}에서 같은 봉안당 안 다른 안치실로 이전합니다.`}
          value={leaveReason}
          onChange={setLeaveReason}
          submitLabel="다음"
          onSubmit={() => {
            if (!leaveReason.trim()) return;
            setReasonModal(null);
          }}
          onClose={cancelTransfer}
        />
      ) : null}
      {reasonModal === "arrive" && transferFrom ? (
        <InternmentReasonModal
          title={`${transferFrom.name} 동이전 — 도착 변경사유`}
          hint={`이전할 안치실 ${destZone}동 ${destFloor}층 ${destRow}행 ${destCol}열에 저장합니다.`}
          value={arriveReason}
          onChange={setArriveReason}
          submitLabel="완료"
          onSubmit={() => {
            if (!arriveReason.trim()) return;
            submitMove(arriveReason);
            setReasonModal(null);
          }}
          onClose={() => setReasonModal(null)}
        />
      ) : null}
      {reasonModal === "intern" ? (
        <InternmentReasonModal
          title="안치 변경사유"
          hint={`${destZone}동 ${destFloor}층 ${destRow}행 ${destCol}열에 안치합니다.`}
          value={changeReason}
          onChange={setChangeReason}
          submitLabel="저장"
          onSubmit={finishIntern}
          onClose={() => setReasonModal(null)}
        />
      ) : null}
      {reasonModal === "other" && leaveTarget ? (
        <InternmentReasonModal
          title={`${leaveTarget.name} 타이전`}
          hint={`${leaveTarget.fromLabel}을 비우고 다른 봉안당으로 이전합니다. 추모관은 유지됩니다.`}
          extraLabel="도착 봉안당명"
          extraValue={destFacility}
          extraPlaceholder="예: ○○추모공원 봉안당"
          extraRequired
          onExtraChange={setDestFacility}
          value={changeReason}
          onChange={setChangeReason}
          submitLabel="완료"
          onSubmit={finishLeaveOut}
          onClose={cancelTransfer}
        />
      ) : null}
      {reasonModal === "dispose" && leaveTarget ? (
        <InternmentReasonModal
          title={`${leaveTarget.name} 폐기`}
          hint={`${leaveTarget.fromLabel} 안치를 폐기합니다. 추모관은 삭제되지 않습니다.`}
          value={changeReason}
          onChange={setChangeReason}
          submitLabel="완료"
          onSubmit={finishLeaveOut}
          onClose={cancelTransfer}
        />
      ) : null}
    </div>
  );
}
