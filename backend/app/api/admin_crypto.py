"""
app/api/admin_crypto.py
관리자 전용 AES-256-GCM 복호화/재암호화 모듈

- AES 키는 서버(환경변수)에만 존재. 브라우저로 절대 전송하지 않음.
- admin / staff JWT 필수.
"""
import hashlib
from typing import Optional, List, Union

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.services.aes256_crypto import decrypt_text, encrypt_text, is_encrypted, AES256_PREFIX
from app.services.password_hash import hash_password
from app.services.jwt_service import verify_token

router = APIRouter(prefix="/api/admin/crypto", tags=["admin-crypto"])
_bearer = HTTPBearer(auto_error=False)

PII_FIELDS = ("name", "email", "phone", "address")


def _require_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
):
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="인증이 필요합니다. /admin-login 에서 다시 로그인해 주세요.",
        )
    payload = verify_token(credentials.credentials, "access")
    uid = int(payload["sub"])
    user = db.query(User).filter(User.id == uid).first()
    if not user or user.user_type not in ("admin", "staff"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="관리자 권한이 필요합니다. (admin/staff 계정으로 로그인)",
        )
    return user


def _safe_decrypt(value: Optional[str]) -> dict:
    """단일 값 복호화 결과 구조."""
    if value is None or value == "":
        return {
            "input": value,
            "encrypted": False,
            "plaintext": value if value is not None else "",
            "ok": True,
            "error": None,
        }
    encrypted = is_encrypted(value)
    try:
        plain = decrypt_text(value)
        return {
            "input": value if not encrypted else f"{AES256_PREFIX}…({len(value)} chars)",
            "encrypted": encrypted,
            "plaintext": plain,
            "ok": True,
            "error": None,
        }
    except Exception as exc:
        return {
            "input": value if not encrypted else f"{AES256_PREFIX}…({len(value)} chars)",
            "encrypted": encrypted,
            "plaintext": None,
            "ok": False,
            "error": str(exc),
        }


def _field_view(val: Optional[str]) -> dict:
    r = _safe_decrypt(val)
    return {
        "plaintext": r["plaintext"],
        "encrypted": r["encrypted"],
        "ok": r["ok"],
        "error": r["error"],
    }


def _user_pii_response(user: User) -> dict:
    pw = user.password or ""
    return {
        "id": user.id,
        "login_id": user.login_id,
        "user_type": user.user_type,
        "fields": {
            "name": _field_view(user.name),
            "email": _field_view(user.email),
            "phone": _field_view(user.phone),
            "address": _field_view(getattr(user, "address", None)),
            "password": {
                "plaintext": None,  # bcrypt는 복호화 불가
                "encrypted": bool(pw.startswith(("$2a$", "$2b$", "$2y$"))),
                "ok": True,
                "error": None,
                "hash_prefix": (pw[:7] + "…") if pw else "",
                "set": bool(pw),
                "note": "비밀번호는 복호화할 수 없습니다. 새 평문을 입력해 재설정하세요.",
            },
        },
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def _set_email_hash(user: User, plain_email: str) -> None:
    norm = plain_email.strip().lower()
    user.email_hash = hashlib.sha256(norm.encode("utf-8")).hexdigest() if norm else None


def _apply_pii_updates(user: User, updates: dict) -> list:
    """평문을 받아 encrypt/hash 후 user 객체에 반영. 변경된 필드명 목록 반환."""
    changed = []

    if "name" in updates and updates["name"] is not None:
        plain = updates["name"].strip()
        user.name = encrypt_text(plain) if plain else None
        changed.append("name")

    if "email" in updates and updates["email"] is not None:
        plain = updates["email"].strip()
        if not plain:
            raise HTTPException(status_code=400, detail="이메일은 비울 수 없습니다.")
        user.email = encrypt_text(plain)
        _set_email_hash(user, plain)
        changed.append("email")

    if "phone" in updates and updates["phone"] is not None:
        plain = updates["phone"].strip()
        user.phone = encrypt_text(plain) if plain else None
        changed.append("phone")

    if "address" in updates and updates["address"] is not None:
        plain = updates["address"].strip()
        if hasattr(user, "address"):
            user.address = encrypt_text(plain) if plain else None
            changed.append("address")

    if "password" in updates and updates["password"] is not None:
        plain = updates["password"].strip()
        if not plain:
            raise HTTPException(status_code=400, detail="비밀번호는 비울 수 없습니다.")
        if len(plain) < 4:
            raise HTTPException(status_code=400, detail="비밀번호는 4자 이상이어야 합니다.")
        if plain.startswith(("$2a$", "$2b$", "$2y$")):
            raise HTTPException(status_code=400, detail="비밀번호는 평문으로 입력하세요. (bcrypt 해시는 저장할 수 없습니다)")
        user.password = hash_password(plain)
        changed.append("password")

    return changed


def _reencrypt_value(raw: Optional[str]):
    """
    DB 값을 현재 키로 다시 암호화.
    반환: (new_value, action) action = skipped|encrypted|reencrypted|failed
    """
    if raw is None or raw == "":
        return raw, "skipped"
    try:
        was_encrypted = is_encrypted(raw)
        plain = decrypt_text(raw) if was_encrypted else raw
        if plain is None or plain == "":
            return raw, "skipped"
        new_cipher = encrypt_text(plain)
        return new_cipher, ("reencrypted" if was_encrypted else "encrypted")
    except Exception:
        return raw, "failed"


class DecryptRequest(BaseModel):
    ciphertext: Union[str, List[str]] = Field(..., description="aes256gcm:v1:… 또는 평문")


class EncryptRequest(BaseModel):
    plaintext: str = Field(..., min_length=0, max_length=4000)


class UpdatePiiRequest(BaseModel):
    """평문 입력 → 서버에서 암호화/해싱 후 DB 저장."""
    name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    password: Optional[str] = Field(
        default=None,
        description="새 비밀번호 평문. bcrypt로 해싱해 저장. 기존 해시는 복호화 불가.",
        min_length=4,
        max_length=128,
    )


class MigrateEncryptRequest(BaseModel):
    """기존 DB PII를 현재 AES 키로 암호화/재암호화해 저장."""
    dry_run: bool = True
    user_id: Optional[int] = None
    fields: List[str] = Field(default_factory=lambda: list(PII_FIELDS))


@router.get("/status")
def crypto_status(admin=Depends(_require_admin)):
    return {
        "enabled": True,
        "algorithm": "AES-256-GCM",
        "prefix": AES256_PREFIX,
        "key_source": "AES256_SECRET_KEY env (SHA-256 derived)",
        "encrypted_fields": [
            "users.email",
            "users.name",
            "users.phone",
            "users.address",
        ],
        "note": "복호화/재암호화는 서버에서만 수행됩니다. AES 키는 클라이언트에 노출되지 않습니다.",
        "admin": admin.login_id,
    }


@router.post("/decrypt")
def decrypt_payload(body: DecryptRequest, admin=Depends(_require_admin)):
    items = body.ciphertext if isinstance(body.ciphertext, list) else [body.ciphertext]
    if len(items) > 50:
        raise HTTPException(status_code=400, detail="한 번에 최대 50개까지 복호화할 수 있습니다.")

    results = [_safe_decrypt(item) for item in items]
    return {
        "count": len(results),
        "results": results,
        "plaintext": results[0]["plaintext"] if len(results) == 1 else None,
        "ok": all(r["ok"] for r in results),
    }


@router.post("/encrypt")
def encrypt_payload(body: EncryptRequest, admin=Depends(_require_admin)):
    cipher = encrypt_text(body.plaintext)
    return {
        "plaintext": body.plaintext,
        "ciphertext": cipher,
        "encrypted": is_encrypted(cipher),
    }


@router.get("/users/by-login/{login_id}")
def decrypt_user_pii_by_login(login_id: str, db: Session = Depends(get_db), admin=Depends(_require_admin)):
    user = db.query(User).filter(User.login_id == login_id.strip()).first()
    if not user:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
    return _user_pii_response(user)


@router.get("/users/{user_id}")
def decrypt_user_pii(user_id: int, db: Session = Depends(get_db), admin=Depends(_require_admin)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
    return _user_pii_response(user)


@router.patch("/users/{user_id}")
def update_user_pii(
    user_id: int,
    body: UpdatePiiRequest,
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """평문 PII/비밀번호를 암호화·해싱해 DB에 저장(기존 값 교체)."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")

    payload = body.model_dump(exclude_unset=True)
    # 비밀번호 빈 문자열은 "변경 안 함"으로 취급
    if payload.get("password") is not None and not str(payload.get("password")).strip():
        payload.pop("password", None)
    if not payload:
        raise HTTPException(status_code=400, detail="변경할 필드가 없습니다.")

    if "email" in payload and payload["email"] is not None:
        plain_email = payload["email"].strip().lower()
        email_hash = hashlib.sha256(plain_email.encode("utf-8")).hexdigest()
        dup = (
            db.query(User)
            .filter(User.email_hash == email_hash, User.id != user.id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=409, detail="이미 사용 중인 이메일입니다.")

    changed = _apply_pii_updates(user, payload)
    if not changed:
        raise HTTPException(status_code=400, detail="변경할 필드가 없습니다.")

    db.add(user)
    db.commit()
    db.refresh(user)

    return {
        "ok": True,
        "changed": changed,
        "user": _user_pii_response(user),
        "message": f"{', '.join(changed)} 필드를 암호화해 저장했습니다.",
    }


@router.post("/users/migrate-encrypt")
def migrate_encrypt_users(
    body: MigrateEncryptRequest,
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """
    기존 DB PII를 현재 AES 키 기준으로 암호화/재암호화 후 저장.
    dry_run=true(기본)면 저장하지 않고 대상만 집계.
    """
    fields = [f for f in body.fields if f in PII_FIELDS]
    if not fields:
        raise HTTPException(status_code=400, detail="유효한 fields가 없습니다.")

    q = db.query(User)
    if body.user_id is not None:
        q = q.filter(User.id == body.user_id)
    users = q.order_by(User.id.asc()).all()

    summary = {
        "scanned": len(users),
        "updated_users": 0,
        "encrypted": 0,
        "reencrypted": 0,
        "skipped": 0,
        "failed": 0,
        "dry_run": body.dry_run,
        "details": [],
    }

    for user in users:
        user_changes = []
        for field in fields:
            if field == "address" and not hasattr(user, "address"):
                continue
            raw = getattr(user, field, None)
            new_val, action = _reencrypt_value(raw)
            if action in ("encrypted", "reencrypted"):
                if not body.dry_run:
                    setattr(user, field, new_val)
                    if field == "email":
                        try:
                            plain = decrypt_text(new_val)
                            _set_email_hash(user, plain or "")
                        except Exception:
                            pass
                user_changes.append({"field": field, "action": action})
                summary[action] += 1
            elif action == "failed":
                summary["failed"] += 1
                user_changes.append({"field": field, "action": action})
            else:
                summary["skipped"] += 1

        if user_changes:
            summary["updated_users"] += 1
            if len(summary["details"]) < 100:
                summary["details"].append({
                    "id": user.id,
                    "login_id": user.login_id,
                    "changes": user_changes,
                })
            if not body.dry_run:
                db.add(user)

    if not body.dry_run:
        db.commit()

    summary["message"] = (
        "미리보기(저장 안 함)" if body.dry_run
        else f"{summary['updated_users']}명 저장 완료"
    )
    return summary
