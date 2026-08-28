/**
 * 가족(초대) 계정은 소유자 전용 화면(결제·요금·제사당 예약 등) 접근 차단.
 * 열람·방문록·헌화·알림(게스트 제사당)은 이 가드 밖.
 */
import { Navigate } from "react-router-dom";
import { getCurrentUser, isFamilyMemberAccount } from "../auth";

export default function RequireOwnerAccount({ children, redirectTo = "/home" }) {
  const user =
    getCurrentUser({ context: "user" }) ||
    getCurrentUser({ allowAdminFallback: true });

  if (isFamilyMemberAccount(user)) {
    return <Navigate to={redirectTo} replace state={{ familyReadonly: true }} />;
  }
  return children;
}
