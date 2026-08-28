import { useEffect, useState } from "react";
import { getNationalCemeteries } from "./api/nationalCemeteryApi";

function NationalCemeteryList() {
  const [cemeteries, setCemeteries] = useState([]);

  useEffect(() => {
    const fetchCemeteries = async () => {
      try {
        const result = await getNationalCemeteries();

        console.log("전국 호국원 API 결과:", result);

        setCemeteries(result.data?.data || []);
      } catch (err) {
        console.error(err);
        alert("전국 호국원 정보를 불러오지 못했습니다.");
      }
    };

    fetchCemeteries();
  }, []);

  return (
    <section style={{ marginTop: "28px" }}>
      <div style={{ marginBottom: "10px" }}>
        <div style={{ color: "#b7791f", fontWeight: "700", fontSize: "13px" }}>
          위치 안내
        </div>
        <h2 style={{ margin: "6px 0 12px" }}>전국 호국원 안내</h2>
      </div>

      <div
        style={{
          background: "#fff",
          border: "1px solid #ddd",
          borderRadius: "2px",
          overflow: "hidden",
        }}
      >
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: "14px",
          }}
        >
          <caption className="visually-hidden">국립묘지 목록</caption>
          <thead>
            <tr style={{ background: "#f3f7f2" }}>
              <th style={thStyle}>구분</th>
              <th style={thStyle}>명칭</th>
              <th style={thStyle}>전화번호</th>
              <th style={thStyle}>홈페이지</th>
              <th style={thStyle}>비고</th>
            </tr>
          </thead>

          <tbody>
            {cemeteries.map((item, index) => (
              <tr key={index}>
                <td style={tdStyle}>{item["구분"]}</td>
                <td style={tdStyle}>{item["명칭"]}</td>
                <td style={tdStyle}>{item["전화번호"]}</td>
                <td style={tdStyle}>
                  {item["홈페이지 주소"] ? (
                    <a
                      href={item["홈페이지 주소"]}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        color: "#0f766e",
                        fontWeight: "700",
                        textDecoration: "none",
                      }}
                    >
                      바로가기
                    </a>
                  ) : (
                    "-"
                  )}
                </td>
                <td style={tdStyle}>{item["비고"]}</td>
              </tr>
            ))}

            {cemeteries.length === 0 && (
              <tr>
                <td style={tdStyle} colSpan="5">
                  전국 호국원 정보를 불러오는 중입니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const thStyle = {
  padding: "12px",
  borderBottom: "1px solid #ddd",
  textAlign: "center",
};

const tdStyle = {
  padding: "12px",
  borderBottom: "1px solid #eee",
  textAlign: "center",
};

export default NationalCemeteryList;