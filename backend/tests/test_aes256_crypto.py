from app.services.aes256_crypto import AES256_PREFIX, decrypt_text, encrypt_text, is_encrypted


def test_encrypt_text_uses_aes256_marker_and_hides_plaintext():
    encrypted = encrypt_text("고인을 기억하는 따뜻한 문장")

    assert encrypted.startswith(AES256_PREFIX)
    assert "고인을 기억" not in encrypted
    assert is_encrypted(encrypted) is True


def test_decrypt_text_returns_original_plaintext():
    original = "가족과 함께한 추모 공간 설명"

    encrypted = encrypt_text(original)

    assert decrypt_text(encrypted) == original


def test_encrypt_text_does_not_encrypt_twice():
    encrypted = encrypt_text("중복 암호화 방지")

    assert encrypt_text(encrypted) == encrypted
