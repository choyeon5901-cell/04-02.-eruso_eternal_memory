# check_decryption.py 파일 수정
from app.services.aes256_crypto import decrypt_text  # 함수 이름을 정확히 수정했습니다!

# DB에서 가져온 암호화된 값
encrypted_val = "$2b$12$4L1e9tO4e7R8s/E.KqFhY.8eL0.w6s5l4.3j2k1m0n9p8o7q6r5s4"

try:
    # 1. 먼저 이 값이 암호화된 형식인지 확인 (is_encrypted 함수 활용)
    from app.services.aes256_crypto import is_encrypted
    print(f"암호화된 데이터인가요?: {is_encrypted(encrypted_val)}")
    
    # 2. 복호화 실행
    decrypted_data = decrypt_text(encrypted_val)
    print(f"성공! 복호화된 결과값: {decrypted_data}")
    
except Exception as e:
    print(f"에러 발생: {e}")