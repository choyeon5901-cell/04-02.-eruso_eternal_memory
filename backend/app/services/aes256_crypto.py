import base64
import hashlib
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


AES256_PREFIX = "aes256gcm:v1:"
DEFAULT_DEV_SECRET = "eruso-eternal-memory-poc-aes256-development-key"


def _get_key() -> bytes:
    secret = os.getenv("AES256_SECRET_KEY", DEFAULT_DEV_SECRET)
    return hashlib.sha256(secret.encode("utf-8")).digest()


def encrypt_text(value: str | None) -> str | None:
    if value is None or value == "":
        return value

    if is_encrypted(value):
        return value

    aesgcm = AESGCM(_get_key())
    nonce = os.urandom(12)
    ciphertext = aesgcm.encrypt(nonce, value.encode("utf-8"), None)
    return AES256_PREFIX + base64.urlsafe_b64encode(nonce + ciphertext).decode("ascii")


def decrypt_text(value: str | None) -> str | None:
    if value is None or value == "" or not is_encrypted(value):
        return value

    payload = base64.urlsafe_b64decode(value.removeprefix(AES256_PREFIX).encode("ascii"))
    nonce = payload[:12]
    ciphertext = payload[12:]
    aesgcm = AESGCM(_get_key())
    return aesgcm.decrypt(nonce, ciphertext, None).decode("utf-8")


def is_encrypted(value: str | None) -> bool:
    return bool(value and value.startswith(AES256_PREFIX))
