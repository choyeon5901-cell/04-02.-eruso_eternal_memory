from fastapi import APIRouter


router = APIRouter(prefix="/api/security", tags=["Security"])


@router.get("/aes256/status")
def get_aes256_status():
    return {
        "enabled": True,
        "algorithm": "AES-256-GCM",
        "key_management": "AES256_SECRET_KEY environment secret, SHA-256 derived 256-bit key",
        "scope": "personal_information_only",
        "encrypted_fields": ["users.email", "users.name", "users.phone", "users.address"],
        "password_policy": "Passwords are not decrypted. They are verified with bcrypt hashes.",
        "admin_decrypt": "/api/admin/crypto/decrypt",
    }
