import { Link } from "react-router-dom";
import { findLoginId, findPassword } from "../api/authApi";
import "../App.css";

function FindAccountPage() {
  const handleFindId = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      const res = await findLoginId({
        name:  formData.get("name"),
        phone: formData.get("phone"),
      });
      alert(`찾은 아이디는 [${res.data.login_id}] 입니다.`);
    } catch (error) {
      alert(error.response?.data?.detail || "일치하는 회원 정보를 찾을 수 없습니다.");
    }
  };

  const handleFindPassword = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      const res = await findPassword({
        loginId: formData.get("loginId"),
        name:    formData.get("name"),
        phone:   formData.get("phone"),
      });
      alert(`${res.data.message}\n임시 비밀번호: ${res.data.temporary_password}`);
    } catch (error) {
      alert(error.response?.data?.detail || "일치하는 회원 정보를 찾을 수 없습니다.");
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-panel fade-in">
        <div className="login-hero-copy">
          <p className="eyebrow">Account Help</p>
          <h1>아이디 · 비밀번호 찾기</h1>
          <p>가입 시 등록한 이름과 휴대폰 번호로 아이디를 찾고, 임시 비밀번호를 발급합니다.</p>
        </div>

        {/* 아이디 찾기 */}
        <form className="auth-form" onSubmit={handleFindId}>
          <label>
            이름
            <input name="name" placeholder="이름 입력" required />
          </label>
          <label>
            휴대폰 번호
            <input name="phone" placeholder="010-0000-0000" type="tel" required />
          </label>
          <button type="submit">아이디 찾기</button>
        </form>

        <hr className="divider" />

        {/* 비밀번호 찾기 */}
        <p style={{ fontSize: 13, fontWeight: 700, color: "var(--navy)", marginBottom: 12 }}>
          임시 비밀번호 발급
        </p>
        <form className="auth-form" onSubmit={handleFindPassword}>
          <label>
            아이디
            <input name="loginId" placeholder="아이디 입력" required />
          </label>
          <label>
            이름
            <input name="name" placeholder="이름 입력" required />
          </label>
          <label>
            휴대폰 번호
            <input name="phone" placeholder="010-0000-0000" type="tel" required />
          </label>
          <button type="submit" style={{ background: "var(--navy-light)" }}>
            임시 비밀번호 발급
          </button>
        </form>

        <div className="auth-links" style={{ marginTop: 20 }}>
          <Link to="/login">로그인으로 돌아가기</Link>
          <Link to="/signup">회원가입</Link>
        </div>
      </section>
    </main>
  );
}

export default FindAccountPage;
