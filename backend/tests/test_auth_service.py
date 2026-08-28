import pytest

from app.services.auth_service import InvalidPasswordHashError, verify_password


def test_verify_password_accepts_valid_bcrypt_hash():
    hashed_password = "$2b$12$JaXpuu6aHrO6.dWrJw3GeOV5AfRRbJLlpZtOHkKZFaklIGvTqwFl."

    assert verify_password("1234", hashed_password) is True


def test_verify_password_rejects_wrong_password():
    hashed_password = "$2b$12$JaXpuu6aHrO6.dWrJw3GeOV5AfRRbJLlpZtOHkKZFaklIGvTqwFl."

    assert verify_password("wrong-password", hashed_password) is False


def test_verify_password_rejects_incomplete_hash():
    with pytest.raises(InvalidPasswordHashError):
        verify_password("1234", "$2a$10$examp")
