import 'package:flutter/material.dart';
import '../../../core/theme/eruso_tokens.dart';
import '../../../core/widgets/eruso_widgets.dart';
import '../../../core/api/api_client.dart';

class LoginScreen extends StatefulWidget {
  final VoidCallback onLoginSuccess;
  final VoidCallback onGoRegister;

  const LoginScreen({
    super.key,
    required this.onLoginSuccess,
    required this.onGoRegister,
  });

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> with TickerProviderStateMixin {
  final _loginIdCtrl   = TextEditingController();
  final _passwordCtrl  = TextEditingController();
  bool _loading = false;
  bool _showPw  = false;

  late final AnimationController _fadeCtrl;
  late final Animation<double> _fade;

  @override
  void initState() {
    super.initState();
    _fadeCtrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));
    _fade = CurvedAnimation(parent: _fadeCtrl, curve: Curves.easeOut);
    _fadeCtrl.forward();
  }

  @override
  void dispose() {
    _fadeCtrl.dispose();
    _loginIdCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    if (_loginIdCtrl.text.trim().isEmpty || _passwordCtrl.text.isEmpty) {
      _showError('아이디와 비밀번호를 입력해 주세요.');
      return;
    }
    setState(() => _loading = true);
    try {
      // 원본 auth.js appLogin() 동일: AuthApi().login() 사용
      await AuthApi().login(
        _loginIdCtrl.text.trim(),
        _passwordCtrl.text,
      );
      widget.onLoginSuccess();
    } on ApiException catch (e) {
      _showError(e.friendlyMessage);
    } catch (_) {
      _showError('로그인에 실패했습니다. 아이디와 비밀번호를 확인해 주세요.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _showError(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg, style: ErusoTypography.bodySm.copyWith(color: Colors.white)),
        backgroundColor: ErusoColors.danger,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: ErusoRadius.borderMd),
        margin: const EdgeInsets.all(ErusoSpacing.s4),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ErusoColors.cream50,
      body: Stack(
        children: [
          // Hero gradient top
          Positioned(
            top: 0, left: 0, right: 0,
            height: 340,
            child: DecoratedBox(
              decoration: const BoxDecoration(gradient: ErusoGradients.hero),
            ),
          ),
          // Glow accent
          Positioned(
            top: 60, right: -60,
            child: Container(
              width: 240, height: 240,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: ErusoColors.gold600.withValues(alpha: 0.07),
              ),
            ),
          ),

          SafeArea(
            child: FadeTransition(
              opacity: _fade,
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: ErusoSpacing.s6),
                child: Column(
                  children: [
                    const SizedBox(height: 60),
                    // ── Logo ──
                    _buildLogo(),
                    const SizedBox(height: 48),

                    // ── Login Card ──
                    Container(
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: ErusoRadius.borderXl,
                        boxShadow: ErusoShadows.xl,
                      ),
                      padding: const EdgeInsets.all(ErusoSpacing.s8),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('로그인',
                            style: ErusoTypography.h3.copyWith(color: ErusoColors.ink900)),
                          const SizedBox(height: 6),
                          Text('소중한 기억이 기다리고 있습니다.',
                            style: ErusoTypography.caption.copyWith(color: ErusoColors.ink500)),
                          const SizedBox(height: 28),

                          // 아이디
                          Text('아이디', style: ErusoTypography.label.copyWith(color: ErusoColors.ink600)),
                          const SizedBox(height: 6),
                          TextField(
                            controller: _loginIdCtrl,
                            decoration: InputDecoration(
                              hintText: '아이디를 입력해 주세요',
                              prefixIcon: const Icon(Icons.person_outline, color: ErusoColors.ink400, size: 20),
                              border: OutlineInputBorder(
                                borderRadius: ErusoRadius.borderSm,
                                borderSide: const BorderSide(color: ErusoColors.ink200),
                              ),
                              focusedBorder: OutlineInputBorder(
                                borderRadius: ErusoRadius.borderSm,
                                borderSide: const BorderSide(color: ErusoColors.navy700, width: 2),
                              ),
                            ),
                            onSubmitted: (_) => _handleLogin(),
                          ),
                          const SizedBox(height: 20),

                          // 비밀번호
                          Text('비밀번호', style: ErusoTypography.label.copyWith(color: ErusoColors.ink600)),
                          const SizedBox(height: 6),
                          TextField(
                            controller: _passwordCtrl,
                            obscureText: !_showPw,
                            decoration: InputDecoration(
                              hintText: '비밀번호를 입력해 주세요',
                              prefixIcon: const Icon(Icons.lock_outline, color: ErusoColors.ink400, size: 20),
                              suffixIcon: IconButton(
                                icon: Icon(
                                  _showPw ? Icons.visibility_off_outlined : Icons.visibility_outlined,
                                  color: ErusoColors.ink400,
                                ),
                                onPressed: () => setState(() => _showPw = !_showPw),
                              ),
                              border: OutlineInputBorder(
                                borderRadius: ErusoRadius.borderSm,
                                borderSide: const BorderSide(color: ErusoColors.ink200),
                              ),
                              focusedBorder: OutlineInputBorder(
                                borderRadius: ErusoRadius.borderSm,
                                borderSide: const BorderSide(color: ErusoColors.navy700, width: 2),
                              ),
                            ),
                            onSubmitted: (_) => _handleLogin(),
                          ),
                          const SizedBox(height: 28),

                          // 로그인 버튼
                          ErusoPrimaryButton(
                            label: '로그인',
                            onPressed: _handleLogin,
                            isLoading: _loading,
                            width: double.infinity,
                          ),
                          const SizedBox(height: 12),

                          // 구분선
                          Row(children: [
                            const Expanded(child: Divider(color: ErusoColors.ink200)),
                            Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 12),
                              child: Text('또는', style: ErusoTypography.caption.copyWith(color: ErusoColors.ink400)),
                            ),
                            const Expanded(child: Divider(color: ErusoColors.ink200)),
                          ]),
                          const SizedBox(height: 12),

                          // 회원가입
                          SizedBox(
                            width: double.infinity,
                            height: 52,
                            child: OutlinedButton(
                              onPressed: widget.onGoRegister,
                              style: OutlinedButton.styleFrom(
                                side: const BorderSide(color: ErusoColors.navy100, width: 1.5),
                                shape: RoundedRectangleBorder(borderRadius: ErusoRadius.borderSm),
                              ),
                              child: Text('회원가입',
                                style: ErusoTypography.button.copyWith(color: ErusoColors.navy700)),
                            ),
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: 32),
                    // 하단 브랜드 카피
                    Text('기억은 가장 오래된 사랑의 모습입니다.',
                      style: ErusoTypography.caption.copyWith(
                        color: ErusoColors.ink400,
                        fontStyle: FontStyle.italic,
                      ),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 32),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLogo() {
    return Column(
      children: [
        // 로고 이미지
        Image.asset(
          'assets/images/logo-iruso-personal.png',
          height: 56,
          errorBuilder: (_, __, ___) => const Icon(
            Icons.lens_blur_rounded,
            color: ErusoColors.cyan500,
            size: 40,
          ),
        ),
        const SizedBox(height: 12),
        Text('이루소',
          style: ErusoTypography.h2.copyWith(
            color: Colors.white,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 6),
        Text('영원의 기억',
          style: ErusoTypography.caption.copyWith(
            color: ErusoColors.gold400,
            letterSpacing: 2.5,
          ),
        ),
      ],
    );
  }
}
