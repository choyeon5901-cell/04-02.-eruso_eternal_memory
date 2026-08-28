import { useEffect, useState } from "react";
import { getNationalCemeteries } from "./api/nationalCemeteryApi";
import KakaoMapView from "./KakaoMapView";

function LocationContentPanel() {
  const [cemeteries, setCemeteries] = useState([]);
  const [keyword, setKeyword] = useState("");
  const [selectedRegion, setSelectedRegion] = useState("전체");
  const [selectedPlace, setSelectedPlace] = useState(null);

  useEffect(() => {
    fetchCemeteries();
  }, []);

  const fetchCemeteries = async () => {
    try {
      const result = await getNationalCemeteries();
      setCemeteries(result.data?.data || []);

      if (result.data?.data?.length > 0) {
        setSelectedPlace(result.data.data[0]);
      }
    } catch (err) {
      console.error(err);
      alert("호국원 정보를 불러오지 못했습니다.");
    }
  };

  const filteredCemeteries = cemeteries.filter((item) => {
    const matchKeyword =
      !keyword ||
      item["명칭"]?.includes(keyword) ||
      item["주소"]?.includes(keyword);

    const matchRegion =
      selectedRegion === "전체" ||
      item["주소"]?.includes(selectedRegion);

    return matchKeyword && matchRegion;
  });

  const handleCreateGuide = () => {
    if (!selectedPlace) {
      alert("장소를 선택해주세요.");
      return;
    }

    alert(
      `${selectedPlace["명칭"]} 방문 안내를 생성합니다.\n주소: ${selectedPlace["주소"]}`
    );
  };

  return (
    <section className="location-content-panel">
      <div className="panel-left">
        <div className="region-list">
          {["전체", "서울", "경기도", "강원도", "전라도", "경상도", "충청도", "제주도"].map(
            (region) => (
              <button
                key={region}
                type="button"
                onClick={() => setSelectedRegion(region)}
                className={selectedRegion === region ? "active" : ""}
              >
                {region}
              </button>
            )
          )}
        </div>

        <div className="place-search-box">
          <div className="section-label">장소 및 내용</div>
          <h3>위치 안내</h3>

          <div className="search-row">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="호국원"
            />

            <select>
              <option value="전체">전체</option>
              <option value="호국원">호국원</option>
              <option value="현충원">현충원</option>
              <option value="추모공원">추모공원</option>
            </select>

            <button type="button">검색하기</button>
          </div>

          <table>
            <caption className="visually-hidden">묘지·추모공원 목록</caption>
            <thead>
              <tr>
                <th>장소</th>
                <th>주소</th>
                <th>전화번호</th>
                <th>이동수단</th>
                <th>상세보기</th>
              </tr>
            </thead>

            <tbody>
              {filteredCemeteries.map((item, index) => (
                <tr key={index}>
                  <td>{item["명칭"]}</td>
                  <td>{item["주소"]}</td>
                  <td>{item["전화번호"]}</td>
                  <td>{item["이동수단"]}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() => setSelectedPlace(item)}
                    >
                      상세보기
                    </button>
                  </td>
                </tr>
              ))}

              {filteredCemeteries.length === 0 && (
                <tr>
                  <td colSpan="5">검색 결과가 없습니다.</td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="content-create-row">
            <textarea placeholder="가족 여행 사진과 함께 나눈 따뜻한 식사 시간" />
            <select>
              <option>따뜻하게</option>
              <option>차분하게</option>
              <option>정중하게</option>
            </select>
            <select>
              <option>추모 메시지</option>
              <option>방문 안내문</option>
              <option>초대 문구</option>
            </select>
            <button type="button">콘텐츠 생성</button>
          </div>
        </div>
      </div>

      <aside className="visit-detail-box">
        <div className="section-label">구분</div>

        <div className="category-buttons">
          <button className="active">전체</button>
          <button>국가/보훈</button>
          <button>지자체</button>
          <button>민간</button>
        </div>

        <h3>방문 안내 상세</h3>

        {selectedPlace ? (
          <>
            <p>장소: {selectedPlace["명칭"]}</p>
            <p>주소: {selectedPlace["주소"]}</p>
            <p>전화번호: {selectedPlace["전화번호"]}</p>

            <div style={{ background: "#0B43B3", padding: "8px", margin: "8px 0" }}>
              지도 테스트 영역
            </div>

            <div style={{ background: "#0B43B3", padding: "8px", margin: "8px 0" }}>
              지도 테스트 영역
            </div>

            <KakaoMapView place={selectedPlace} />

            <select>
              <option>대중교통</option>
              <option>자가용</option>
              <option>도보</option>
            </select>

            <button type="button" onClick={handleCreateGuide}>
              방문 안내 생성
            </button>

            <div className="guide-message">
              검색 결과에서 상세보기를 누르면 방문 안내가 이 영역에 표시됩니다.
            </div>
          </>
        ) : (
          <p>선택된 장소가 없습니다.</p>
        )}
      </aside>
    </section>
  );
}

export default LocationContentPanel;