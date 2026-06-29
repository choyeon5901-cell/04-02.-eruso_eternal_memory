import 'package:flutter/material.dart';
import '../../../core/theme/eruso_tokens.dart';
import '../../../core/widgets/eruso_widgets.dart';
import '../../../core/api/api_client.dart';

class ProfileScreen extends StatefulWidget {
  final VoidCallback onLogout;

  const ProfileScreen({super.key, required this.onLogout});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  Map<String, dynamic>? _profile;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      // 원본: getProfile() → GET /auth/me
      final res = await AuthApi().getProfile();
      if (mounted) setState(() => _profile = res);
    } catch (_) {}
    finally { if (mounted) setState(() => _loading = false); }
  }

  Future<void> _handleLogout() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: ErusoRadius.borderXl),
        title: Text('로그아웃', style: ErusoTypography.h4.copyWith(color: ErusoColors.ink900)),
        content: Text('정말 로그아웃 하실까요?',
          style: ErusoTypography.body.copyWith(color: ErusoColors.ink600)),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text('취소', style: ErusoTypography.label.copyWith(color: ErusoColors.ink500)),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text('로그아웃',
              style: ErusoTypography.label.copyWith(color: ErusoColors.danger)),
          ),
        ],
      ),
    );
    if (confirmed == true) {
      // 원본: logout() → SharedPreferences 전체 토큰 삭제
      await AuthApi().logout();
      widget.onLogout();
    }
  }

  @override
  Widget build(BuildContext context) {
    final name  = _profile?['name'] as String? ?? '-';
    final email = _profile?['email'] as String? ?? '-';
    final id    = _profile?['login_id'] as String? ?? '-';

    return Scaffold(
      backgroundColor: ErusoColors.cream50,
      body: CustomScrollView(
        slivers: [
          // ── Hero ──────────────────────────────────────────
          SliverToBoxAdapter(
            child: Stack(
              children: [
                SizedBox(
                  height: 200,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      const DecoratedBox(
                        decoration: BoxDecoration(gradient: ErusoGradients.hero),
                      ),
                      DecoratedBox(
                        decoration: BoxDecoration(
                          color: ErusoColors.gold600.withValues(alpha: 0.04),
                        ),
                      ),
                    ],
                  ),
                ),
                SafeArea(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(
                      ErusoSpacing.s6, ErusoSpacing.s6, ErusoSpacing.s6, 0),
                    child: Row(
                      children: [
                        Container(
                          width: 72, height: 72,
                          decoration: BoxDecoration(
                            color: ErusoColors.navy600,
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: ErusoColors.gold600.withValues(alpha: 0.5),
                              width: 2,
                            ),
                          ),
                          child: Center(
                            child: Text(
                              name.isNotEmpty ? name[0] : '?',
                              style: ErusoTypography.h2.copyWith(
                                color: Colors.white, fontWeight: FontWeight.w700),
                            ),
                          ),
                        ),
                        const SizedBox(width: 16),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(name,
                              style: ErusoTypography.h3.copyWith(
                                color: Colors.white, fontWeight: FontWeight.w700)),
                            const SizedBox(height: 4),
                            Text(email,
                              style: ErusoTypography.caption.copyWith(
                                color: ErusoColors.gold400)),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),

          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.all(ErusoSpacing.s4),
              child: Column(
                children: [
                  const SizedBox(height: ErusoSpacing.s2),
                  // Info card
                  ErusoCard(
                    padding: const EdgeInsets.all(ErusoSpacing.s5),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(Icons.person_outline,
                              color: ErusoColors.navy700, size: 18),
                            const SizedBox(width: 8),
                            Text('내 정보',
                              style: ErusoTypography.label.copyWith(
                                color: ErusoColors.navy700, fontWeight: FontWeight.w600)),
                          ],
                        ),
                        const SizedBox(height: 12),
                        const ErusoDividerGold(),
                        const SizedBox(height: 12),
                        if (_loading) ...[
                          const ErusoShimmerBox(width: double.infinity, height: 20),
                          const SizedBox(height: 12),
                          const ErusoShimmerBox(width: double.infinity, height: 20),
                        ] else ...[
                          _infoRow('이름', name),
                          _infoRow('아이디', id),
                          _infoRow('이메일', email),
                        ],
                      ],
                    ),
                  ),

                  const SizedBox(height: ErusoSpacing.s3),

                  // Actions card
                  ErusoCard(
                    padding: EdgeInsets.zero,
                    child: Column(
                      children: [
                        _actionTile(
                          icon: Icons.notifications_outlined,
                          label: '알림 설정',
                          onTap: () {},
                        ),
                        const Divider(height: 1, color: ErusoColors.ink100),
                        _actionTile(
                          icon: Icons.lock_outline,
                          label: '비밀번호 변경',
                          onTap: () {},
                        ),
                        const Divider(height: 1, color: ErusoColors.ink100),
                        _actionTile(
                          icon: Icons.help_outline,
                          label: '고객센터 / 문의',
                          onTap: () {},
                        ),
                        const Divider(height: 1, color: ErusoColors.ink100),
                        _actionTile(
                          icon: Icons.privacy_tip_outlined,
                          label: '개인정보처리방침',
                          onTap: () {},
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: ErusoSpacing.s4),

                  // Logout
                  SizedBox(
                    width: double.infinity,
                    height: 52,
                    child: OutlinedButton(
                      onPressed: _handleLogout,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: ErusoColors.danger,
                        side: const BorderSide(
                          color: ErusoColors.danger, width: 1),
                        shape: RoundedRectangleBorder(
                          borderRadius: ErusoRadius.borderSm),
                      ),
                      child: Text('로그아웃',
                        style: ErusoTypography.button.copyWith(
                          color: ErusoColors.danger)),
                    ),
                  ),

                  const SizedBox(height: ErusoSpacing.s5),
                  // Version
                  Text('이루소 v1.0.0 · eternal memory',
                    style: ErusoTypography.caption.copyWith(color: ErusoColors.ink300)),
                  const SizedBox(height: ErusoSpacing.s12),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _infoRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          SizedBox(
            width: 64,
            child: Text(label,
              style: ErusoTypography.label.copyWith(color: ErusoColors.ink500)),
          ),
          Expanded(
            child: Text(value,
              style: ErusoTypography.body.copyWith(color: ErusoColors.ink700)),
          ),
        ],
      ),
    );
  }

  Widget _actionTile({required IconData icon, required String label, required VoidCallback onTap}) {
    return InkWell(
      onTap: onTap,
      borderRadius: ErusoRadius.borderLg,
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: ErusoSpacing.s5, vertical: ErusoSpacing.s4),
        child: Row(
          children: [
            Icon(icon, color: ErusoColors.navy700, size: 20),
            const SizedBox(width: 14),
            Expanded(
              child: Text(label,
                style: ErusoTypography.body.copyWith(color: ErusoColors.ink700)),
            ),
            const Icon(Icons.chevron_right, color: ErusoColors.ink300, size: 18),
          ],
        ),
      ),
    );
  }
}
