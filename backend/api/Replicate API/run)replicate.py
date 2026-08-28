import replicate

# [주의] 아래 따옴표 안에 r8_ 로 시작하는 실제 토큰을 정확히 붙여넣으세요!
API_TOKEN = "r8_OGL4fumkrHpjIApNSvNVEO4BAL1nYX548Ivci"             
print("\n--- [보안 진단 테스트] ---")
print(f"입력된 토큰 길이: {len(API_TOKEN)} 자")
print(f"입력된 토큰 시작 부분: {API_TOKEN[:3]}")

# 토큰이 정상적으로 입력되었는지 검사
if not API_TOKEN.startswith("r8_"):
    print("❌ [오류] 토큰이 'r8_'로 시작하지 않습니다. 한글이 남아있거나 잘못 복사되었습니다.")
    exit()
elif len(API_TOKEN) < 35:
    print("❌ [오류] 토큰의 길이가 너무 짧습니다. 전체가 복사되지 않았습니다.")
    exit()
else:
    print("✅ 토큰 형식 정상 확인 완료! API 호출을 시도합니다...\n")

# 클라이언트 강제 생성
client = replicate.Client(api_token=API_TOKEN)

def restore_face(image_url):
    print(f"복원 엔진 호출 중: {image_url}")
    try:
        output = client.run(
            "sczhou/codeformer:7de2ea26c6e6d1e57c6b5b5502a90098f6580f4f728c7c259837a77e81b67484",
            input={
                "image": image_url,
                "codeformer_fidelity": 0.5,
                "background_enhance": True
            }
        )
        return output
    except Exception as e:
        return f"에러 발생: {e}"

if __name__ == "__main__":
    url = "https://raw.githubusercontent.com/sczhou/CodeFormer/master/inputs/whole_imgs/02.jpg"
    print(f"복원 결과물: {restore_face(url)}")