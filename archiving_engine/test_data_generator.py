import requests
import uuid

# API 서버 주소
URL = "http://127.0.0.1:8000/api/process-archive"

def generate_test_data(n):
    for i in range(n):
        payload = {
            "file_paths": {
                "drone_logs": [f"/data/flight_{i}.log"],
                "biometric_data": [f"/data/health_{i}.csv"]
            }
        }
        response = requests.post(URL, json=payload)
        print(f"[{i+1}/{n}] 결과: {response.status_code}, report_id: {response.json().get('report_id')}")

if __name__ == "__main__":
    generate_test_data(10) # 10개의 테스트 데이터 삽입