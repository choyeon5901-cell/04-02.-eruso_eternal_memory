import replicate
import os

# 본인의 진짜 토큰을 넣으세요
API_TOKEN = "r8_OGL4fumkrHpjIApNSvNVEO4BAL1nYX548Ivci"

client = replicate.Client(api_token=API_TOKEN)

def restore_face_local(file_path):
    print(f"복원 엔진 호출 중 (로컬 파일): {file_path}")
    try:
        # 1. 로컬 파일을 바이너리 읽기 모드('rb')로 엽니다.
        with open(file_path, "rb") as image_file:
            # 2. 'image' 파라미터에 파일 객체를 직접 전달합니다.
            output = client.run(
                "nightmareai/real-esrgan:42fed1c4974146d4d2414e2be2c5277c7fcf05fcc3a73abf41610695738c1d7b",
                input={
                    "image": image_file,  
                    "face_enhance": True, 
                    "scale": 2             
                }
            )
        return output
    except FileNotFoundError:
        return f"에러 발생: '{file_path}' 파일을 찾을 수 없습니다. 경로와 파일명을 다시 확인해주세요."
    except Exception as e:
        return f"에러 발생: {e}"

if __name__ == "__main__":
    # 윈도우 경로를 복사해서 넣을 때는 따옴표 앞에 반드시 소문자 r을 붙여주세요!
    # 예시: r"C:\Users\Downloads\my_photo.jpg"
    
    local_image_path = r"C:\GitHub\04-02. eruso_eternal_memory\backend\api\Replicate_API\image_down\222.jpg"
    
    print(f"복원 결과물: {restore_face_local(local_image_path)}")