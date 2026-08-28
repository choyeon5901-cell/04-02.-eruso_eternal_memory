import base64
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

# 1. 시스템에 설정된 비밀 키 (환경변수 등에서 가져오는 값과 동일해야 함)
# 이 키를 모르면 복호화가 불가능합니다. (백엔드 .env 파일 확인 필요)
SECRET_KEY = b'0123456789abcdef0123456789abcdef' 

def decrypt_data(encrypted_string):
    if not encrypted_string.startswith("aes256gcm:v1:"):
        return encrypted_string  # 암호화된 형식이 아니면 그대로 반환

    # 'aes256gcm:v1:' 부분 제거 후 데이터 추출
    data = encrypted_string.replace("aes256gcm:v1:", "")
    raw_data = base64.urlsafe_b64decode(data.encode())
    
    # GCM 복호화 (첫 12바이트는 nonce, 나머지는 데이터)
    nonce = raw_data[:12]
    ciphertext = raw_data[12:]
    
    aesgcm = AESGCM(SECRET_KEY)
    decrypted_data = aesgcm.decrypt(nonce, ciphertext, None)
    
    return decrypted_data.decode('utf-8')

# 사용 예시: DB에서 가져온 문자열
encrypted_val = "$2b$12$4L1e9tO4e7R8s/E.KqFhY.8eL0.w6s5l4.3j2k1m0n9p8o7q6r5s4"
print(decrypt_data(encrypted_val))