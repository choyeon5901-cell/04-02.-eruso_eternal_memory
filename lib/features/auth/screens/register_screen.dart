// ============================================================
// RegisterScreen — 원본 RegisterScreen.js 완전 포팅
//
// Step 0: 계정 정보 (loginId, password, name, email, phone)
// Step 1: 고인 정보 (deceasedName, birth, death, relation, roomDesc)
//
// POST /app/register (원스텝 + 추모관 자동생성)
// ============================================================
import 'package:flutter/material.dart';
import '../../../core/theme/eruso_tokens.dart';
import '../../../core/widgets/eruso_widgets.dart';
import '../../../core/api/api_client.dart';

class RegisterScreen extends StatefulWidget {
  final VoidCallback onRegisterSuccess;
  final VoidCallback onGoLogin;

  const RegisterScreen({
    super.key,
    required this.onRegisterSuccess,
    required this.onGoLogin,
  });

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  // ── Step 0: 계정 정보 ───────────────────────────────────
  final _loginIdCtrl = TextEditingController();
  final _pwCtrl      = TextEditingController();
  final _pw2Ctrl     = TextEditingController();
  final _nameCtrl    = TextEditingController();
  final _emailCtrl   = TextEditingController();
  final _phoneCtrl   = TextEditingController();

  // ── Step 1: 고인 정보 ───────────────────────────────────
  final _deceasedNameCtrl = TextEditingController();
  final _birthCtrl        = TextEditingController();
  final _deathCtrl        = TextEditingController();
  final _roomDescCtrl     = TextEditingController();

  int    _step    = 0;
  bool   _loading = false;
  bool   _showPw  = false;
  bool   _showPw2 = false;
  String _relation = '';

  final _relations = ['부친', '모친', '배우자', '조부', '조모', '자녀', '형제', '기타'];

  @override
  void dispose() {
    _loginIdCtrl.dispose();
    _pwCtrl.dispose();
    _pw2Ctrl.dispose();
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _phoneCtrl.dispose();
    _deceasedNameCtrl.dispose();
    _birthCtrl.dispose();
    _deathCtrl.dispose();
    _roomDescCtrl.dispose();
    super.dispose();
  }

  // ── Step 0 유효성 검사 → Step 1 이동 ────────────────────
  void _goStep1() {
    final loginId = _loginIdCtrl.text.trim();
    final pw      = _pwCtrl.text;
    final pw2     = _pw2Ctrl.text;
    final name    = _nameCtrl.text.trim();

    if (loginId.isEmpty || pw.isEmpty || name.isEmpty) {
      _showError('아이디, 비밀번호, 이름은 필수입니다.');
      return;
    }
    if (pw != pw2) {
      _showError('비밀번호가 일치하지 않습니다.');
      return;
    }
    if (pw.length < 6) {
      _showError('비밀번호는 6자 이상이어야 합니다.');
      return;
    }
    setState(() => _step = 1);
  }

  // ── 최종 회원가입 제출 (/app/register) ──────────────────
  Future<void> _handleRegister() async {
    final deceasedName = _deceasedNameCtrl.text.trim();
    if (deceasedName.isEmpty) {
      _showError('고인 성함은 필수입니다.');
      return;
    }
    setState(() => _loading = true);
    try {
      // 원본 appRegister() 와 동일한 페이로드
      await AuthApi().register({
        'login_id': _loginIdCtrl.text.trim(),
        'password': _pwCtrl.text,
        'name':     _nameCtrl.text.trim(),
        if (_emailCtrl.text.trim().isNotEmpty) 'email': _emailCtrl.text.trim(),
        if (_phoneCtrl.text.trim().isNotEmpty) 'phone': _phoneCtrl.text.trim(),
        'deceased_name':       deceasedName,
        if (_birthCtrl.text.trim().isNotEmpty)
          'deceased_birth': _birthCtrl.text.trim(),
        if (_deathCtrl.text.trim().isNotEmpty)
          'deceased_death': _deathCtrl.text.trim(),
        if (_relation.isNotEmpty) 'relation': _relation,
        if (_roomDescCtrl.text.trim().isNotEmpty)
          'room_description': _roomDescCtrl.text.trim(),
      });
      if (mounted) {
        _showSuccess('가입이 완료됐습니다! 추모관이 자동으로 생성됐습니다.');
        await Future.delayed(const Duration(milliseconds: 1400));
        widget.onRegisterSuccess();
      }
    } on ApiException catch (e) {
      _showError(e.friendlyMessage);
    } catch (_) {
      _showError('회원가입에 실패했습니다. 아이디가 이미 사용 중일 수 있습니다.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _showError(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
      content: Text(msg,
        style: ErusoTypography.bodySm.copyWith(color: Colors.white)),
      backgroundColor: ErusoColors.danger,
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: ErusoRadius.borderMd),
      margin: const EdgeInsets.all(ErusoSpacing.s4),
    ));
  }

  void _showSuccess(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
      content: Text(msg,
        style: ErusoTypography.bodySm.copyWith(color: Colors.white)),
      backgroundColor: ErusoColors.success,
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: ErusoRadius.borderMd),
      margin: const EdgeInsets.all(ErusoSpacing.s4),
      duration: const Duration(seconds: 2),
    ));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ErusoColors.cream50,
      body: Stack(
        children: [
          Positioned(
            top: 0, left: 0, right: 0, height: 220,
            child: const DecoratedBox(
              decoration: BoxDecoration(gradient: ErusoGradients.hero),
            ),
          ),
          SafeArea(
            child: Column(
              children: [
                // ── 헤더 ────────────────────────────────────
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    ErusoSpacing.s5, ErusoSpacing.s4,
                    ErusoSpacing.s5, ErusoSpacing.s5),
                  child: Row(
                    children: [
                      GestureDetector(
                        onTap: _step == 0
                          ? widget.onGoLogin
                          : () => setState(() => _step = 0),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.arrow_back_ios,
                              color: Colors.white, size: 16),
                            Text(_step == 0 ? '로그인으로' : '이전',
                              style: ErusoTypography.label
                                .copyWith(color: Colors.white)),
                          ],
                        ),
                      ),
                      const Spacer(),
                      Column(
                        children: [
                          Text('회원가입',
                            style: ErusoTypography.h3
                              .copyWith(color: Colors.white)),
                          const SizedBox(height: 4),
                          Text(_step == 0 ? '계정 정보' : '고인 정보',
                            style: ErusoTypography.caption
                              .copyWith(color: ErusoColors.gold400)),
                        ],
                      ),
                      const Spacer(),
                      // 단계 표시기
                      Row(children: [
                        _StepDot(active: _step == 0, done: _step > 0),
                        Container(
                          width: 20, height: 1,
                          color: Colors.white.withValues(alpha: 0.3)),
                        _StepDot(active: _step == 1, done: false),
                      ]),
                    ],
                  ),
                ),

                Expanded(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(
                      horizontal: ErusoSpacing.s5),
                    child: _step == 0 ? _buildStep0() : _buildStep1(),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // ── STEP 0: 계정 정보 ────────────────────────────────────
  Widget _buildStep0() {
    return Container(
      margin: const EdgeInsets.only(bottom: ErusoSpacing.s8),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: ErusoRadius.borderXl,
        boxShadow: ErusoShadows.xl,
      ),
      padding: const EdgeInsets.all(ErusoSpacing.s6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            Container(
              width: 44, height: 44,
              decoration: BoxDecoration(
                color: ErusoColors.navy50,
                borderRadius: ErusoRadius.borderMd,
              ),
              child: const Icon(Icons.person_add_outlined,
                color: ErusoColors.navy700, size: 22),
            ),
            const SizedBox(width: 12),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('계정 정보',
                  style: ErusoTypography.h4
                    .copyWith(color: ErusoColors.ink900)),
                Text('로그인에 사용할 정보를 입력해 주세요.',
                  style: ErusoTypography.caption
                    .copyWith(color: ErusoColors.ink500)),
              ],
            ),
          ]),
          const SizedBox(height: ErusoSpacing.s5),
          const ErusoDividerGold(),
          const SizedBox(height: ErusoSpacing.s5),

          // 아이디
          _label('아이디 *'),
          _textField(_loginIdCtrl, '사용할 아이디',
            Icons.alternate_email),
          const SizedBox(height: ErusoSpacing.s4),

          // 비밀번호
          _label('비밀번호 * (6자 이상)'),
          _pwField(_pwCtrl, '비밀번호', _showPw,
            () => setState(() => _showPw = !_showPw)),
          const SizedBox(height: ErusoSpacing.s4),

          // 비밀번호 확인
          _label('비밀번호 확인 *'),
          _pwField(_pw2Ctrl, '비밀번호 재입력', _showPw2,
            () => setState(() => _showPw2 = !_showPw2)),
          const SizedBox(height: ErusoSpacing.s4),

          // 이름
          _label('이름 *'),
          _textField(_nameCtrl, '성함을 입력해 주세요',
            Icons.person_outline),
          const SizedBox(height: ErusoSpacing.s4),

          // 이메일 (선택)
          _label('이메일 (선택)'),
          _textField(_emailCtrl, '이메일 주소', Icons.mail_outline,
            keyboardType: TextInputType.emailAddress),
          const SizedBox(height: ErusoSpacing.s4),

          // 휴대폰 (선택)
          _label('휴대폰 (선택)'),
          _textField(_phoneCtrl, '010-0000-0000', Icons.phone_outlined,
            keyboardType: TextInputType.phone),
          const SizedBox(height: ErusoSpacing.s6),

          ErusoNavyButton(
            label: '다음 — 고인 정보 입력 →',
            onPressed: _goStep1,
            width: double.infinity,
          ),
          const SizedBox(height: ErusoSpacing.s3),

          // 약관 안내
          Text(
            '가입 시 이루소 서비스 이용약관 및\n개인정보처리방침에 동의하는 것으로 간주됩니다.',
            style: ErusoTypography.caption.copyWith(color: ErusoColors.ink400),
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }

  // ── STEP 1: 고인 정보 ────────────────────────────────────
  Widget _buildStep1() {
    return Container(
      margin: const EdgeInsets.only(bottom: ErusoSpacing.s8),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: ErusoRadius.borderXl,
        boxShadow: ErusoShadows.xl,
      ),
      padding: const EdgeInsets.all(ErusoSpacing.s6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            Container(
              width: 44, height: 44,
              decoration: BoxDecoration(
                color: ErusoColors.gold100,
                borderRadius: ErusoRadius.borderMd,
              ),
              child: const Icon(Icons.spa_outlined,
                color: ErusoColors.gold600, size: 22),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('고인 정보',
                    style: ErusoTypography.h4
                      .copyWith(color: ErusoColors.ink900)),
                  Text('추모관이 자동으로 생성됩니다.',
                    style: ErusoTypography.caption
                      .copyWith(color: ErusoColors.ink500)),
                ],
              ),
            ),
          ]),
          const SizedBox(height: ErusoSpacing.s5),
          const ErusoDividerGold(),
          const SizedBox(height: ErusoSpacing.s5),

          // 고인 성함
          _label('고인 성함 *'),
          _textField(_deceasedNameCtrl, '고인의 성함을 입력해 주세요',
            Icons.person_outline),
          const SizedBox(height: ErusoSpacing.s4),

          // 관계
          _label('관계 (선택)'),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6, runSpacing: 6,
            children: _relations.map((r) {
              final isActive = _relation == r;
              return GestureDetector(
                onTap: () => setState(() => _relation = r),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14, vertical: 8),
                  decoration: BoxDecoration(
                    color: isActive
                      ? ErusoColors.navy700 : ErusoColors.cream50,
                    borderRadius: ErusoRadius.borderFull,
                    border: Border.all(
                      color: isActive
                        ? ErusoColors.navy700 : ErusoColors.ink200),
                  ),
                  child: Text(r,
                    style: ErusoTypography.label.copyWith(
                      color: isActive ? Colors.white : ErusoColors.ink600)),
                ),
              );
            }).toList(),
          ),
          const SizedBox(height: ErusoSpacing.s4),

          // 생년월일 (선택)
          _label('생년월일 (선택)'),
          _textField(_birthCtrl, '예: 1940-01-01',
            Icons.calendar_today_outlined),
          const SizedBox(height: ErusoSpacing.s4),

          // 기일 (선택)
          _label('기일 (선택)'),
          _textField(_deathCtrl, '예: 2024-03-15',
            Icons.event_outlined),
          const SizedBox(height: ErusoSpacing.s4),

          // 추모관 소개 (선택)
          _label('추모관 소개 (선택)'),
          Container(
            decoration: BoxDecoration(
              border: Border.all(color: ErusoColors.ink200),
              borderRadius: ErusoRadius.borderSm,
            ),
            child: TextField(
              controller: _roomDescCtrl,
              maxLines: 3,
              decoration: const InputDecoration(
                hintText: '고인에 대한 간단한 소개나 추모 메시지',
                border: InputBorder.none,
                contentPadding: EdgeInsets.all(ErusoSpacing.s4),
              ),
            ),
          ),
          const SizedBox(height: ErusoSpacing.s6),

          // 제출 버튼
          ErusoPrimaryButton(
            label: '가입 완료 및 추모관 생성',
            onPressed: _handleRegister,
            isLoading: _loading,
            width: double.infinity,
            icon: const Icon(Icons.spa_outlined, color: Colors.white, size: 18),
          ),
          const SizedBox(height: ErusoSpacing.s3),
          Center(
            child: Text('추모관이 자동으로 생성됩니다.',
              style: ErusoTypography.caption
                .copyWith(color: ErusoColors.ink400)),
          ),
        ],
      ),
    );
  }

  Widget _label(String text) => Padding(
    padding: const EdgeInsets.only(bottom: 6),
    child: Text(text,
      style: ErusoTypography.label.copyWith(color: ErusoColors.ink600)),
  );

  Widget _textField(
    TextEditingController ctrl,
    String hint,
    IconData icon, {
    TextInputType? keyboardType,
  }) {
    return TextField(
      controller: ctrl,
      keyboardType: keyboardType,
      decoration: InputDecoration(
        hintText: hint,
        prefixIcon: Icon(icon, color: ErusoColors.ink400, size: 20),
        border: OutlineInputBorder(
          borderRadius: ErusoRadius.borderSm,
          borderSide: const BorderSide(color: ErusoColors.ink200),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: ErusoRadius.borderSm,
          borderSide: const BorderSide(
            color: ErusoColors.navy700, width: 2),
        ),
      ),
    );
  }

  Widget _pwField(
    TextEditingController ctrl,
    String hint,
    bool show,
    VoidCallback toggle,
  ) {
    return TextField(
      controller: ctrl,
      obscureText: !show,
      decoration: InputDecoration(
        hintText: hint,
        prefixIcon: const Icon(
          Icons.lock_outline, color: ErusoColors.ink400, size: 20),
        suffixIcon: IconButton(
          icon: Icon(
            show ? Icons.visibility_off_outlined
                 : Icons.visibility_outlined,
            color: ErusoColors.ink400,
          ),
          onPressed: toggle,
        ),
        border: OutlineInputBorder(
          borderRadius: ErusoRadius.borderSm,
          borderSide: const BorderSide(color: ErusoColors.ink200),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: ErusoRadius.borderSm,
          borderSide: const BorderSide(
            color: ErusoColors.navy700, width: 2),
        ),
      ),
    );
  }
}

// ── 단계 표시 점 ─────────────────────────────────────────────
class _StepDot extends StatelessWidget {
  final bool active;
  final bool done;
  const _StepDot({required this.active, required this.done});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 20, height: 20,
      decoration: BoxDecoration(
        color: active
          ? ErusoColors.gold600
          : done
            ? ErusoColors.navy700
            : Colors.white.withValues(alpha: 0.3),
        shape: BoxShape.circle,
        border: Border.all(
          color: active
            ? ErusoColors.gold600
            : Colors.white.withValues(alpha: 0.5)),
      ),
      child: done
        ? const Icon(Icons.check, color: Colors.white, size: 12)
        : active
          ? Center(
              child: Text('●',
                style: TextStyle(
                  color: Colors.white, fontSize: 8)),
            )
          : null,
    );
  }
}
