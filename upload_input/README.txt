# 사진 직접 등록 폴더

여기에 사진을 넣고 upload_photos.py를 실행하세요.

파일명 규칙: 숫자 순서대로 정렬됨
  예) 1.jpg, 2.jpg, 3.jpg
  또는) photo1.jpg, photo2.jpg (이름 기준 오름차순)

실행 예시:
  cd C:\GitHub\04-02. eruso_eternal_memory
  python upload_photos.py --room_id 42

옵션:
  --room_id 42        추모관 ID (필수)
  --clear             기존 사진 모두 삭제 후 새로 등록
  --start_at 5        5번부터 순번 시작

현재 추모관 ID 확인:
  앱 > 추모관 상세 > URL 또는 관리자 화면에서 확인