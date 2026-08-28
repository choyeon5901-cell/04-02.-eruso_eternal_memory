import bcrypt


class InvalidPasswordHashError(ValueError):
    """Raised when a stored password hash cannot be verified safely."""


def verify_password(plain_password: str, stored_password: str) -> bool:
    if not plain_password or not stored_password:
        return False

    if stored_password.startswith(("$2a$", "$2b$", "$2y$")):
        if len(stored_password) < 55:
            raise InvalidPasswordHashError("Stored bcrypt hash is incomplete.")

        try:
            return bcrypt.checkpw(
                plain_password.encode("utf-8"),
                stored_password.encode("utf-8"),
            )
        except ValueError as exc:
            raise InvalidPasswordHashError("Stored bcrypt hash is invalid.") from exc

    raise InvalidPasswordHashError("Unsupported password hash format.")
