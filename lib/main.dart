import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'core/theme/eruso_tokens.dart';
import 'core/widgets/eruso_widgets.dart';
import 'core/api/api_client.dart';

import 'features/auth/screens/login_screen.dart';
import 'features/auth/screens/register_screen.dart';
import 'features/home/screens/home_screen.dart';
import 'features/memorial/screens/memorial_detail_screen.dart';
import 'features/memorial/screens/create_memorial_screen.dart';
import 'features/guestbook/screens/guestbook_write_screen.dart';
import 'features/profile/screens/profile_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.light,
  ));
  runApp(const ErusoApp());
}

class ErusoApp extends StatelessWidget {
  const ErusoApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: '이루소',
      debugShowCheckedModeBanner: false,
      theme: ErusoTheme.light,
      home: const _RootNavigator(),
    );
  }
}

// ── Root Navigator — Auth state + Screen routing ─────────────
class _RootNavigator extends StatefulWidget {
  const _RootNavigator();

  @override
  State<_RootNavigator> createState() => _RootNavigatorState();
}

enum _Screen {
  splash,
  login,
  register,
  home,
  memorialDetail,
  createMemorial,
  guestbookWrite,
  profile,
}

class _RootNavigatorState extends State<_RootNavigator> {
  _Screen _screen    = _Screen.splash;
  int     _tabIndex  = 0;
  bool    _isLoggedIn = false;

  Map<String, dynamic>? _selectedMemorial;

  @override
  void initState() {
    super.initState();
    _checkAuth();
  }

  Future<void> _checkAuth() async {
    await Future.delayed(const Duration(milliseconds: 600));
    // ApiClient().getUser() 싱글턴으로 SharedPreferences 토큰 확인
    final token = await ApiClient().getAccessToken();
    if (mounted) {
      setState(() {
        _isLoggedIn = token != null && token.isNotEmpty;
        _screen     = _isLoggedIn ? _Screen.home : _Screen.login;
      });
    }
  }

  void _goTo(_Screen screen, {Map<String, dynamic>? memorial}) {
    setState(() {
      _screen = screen;
      if (memorial != null) _selectedMemorial = memorial;
    });
  }

  @override
  Widget build(BuildContext context) {
    // Splash
    if (_screen == _Screen.splash) {
      return _SplashScreen();
    }

    // Auth
    if (_screen == _Screen.login) {
      return LoginScreen(
        onLoginSuccess: () => _goTo(_Screen.home),
        onGoRegister:   () => _goTo(_Screen.register),
      );
    }
    if (_screen == _Screen.register) {
      return RegisterScreen(
        onRegisterSuccess: () => _goTo(_Screen.login),
        onGoLogin:         () => _goTo(_Screen.login),
      );
    }

    // Memorial Detail
    if (_screen == _Screen.memorialDetail && _selectedMemorial != null) {
      return MemorialDetailScreen(
        memorial: _selectedMemorial!,
        onBack:         () => _goTo(_Screen.home),
        onOpenGuestbook: (m) => _goTo(_Screen.guestbookWrite, memorial: m),
      );
    }

    // Create Memorial
    if (_screen == _Screen.createMemorial) {
      return CreateMemorialScreen(
        onBack:    () => _goTo(_Screen.home),
        onSuccess: () => _goTo(_Screen.home),
      );
    }

    // Guestbook Write
    if (_screen == _Screen.guestbookWrite && _selectedMemorial != null) {
      return GuestbookWriteScreen(
        memorial:  _selectedMemorial!,
        onBack:    () => _goTo(_Screen.memorialDetail),
        onSuccess: () {},
      );
    }

    // Main (with Bottom Tab Bar)
    return _MainShell(
      tabIndex: _tabIndex,
      onTabChanged: (i) => setState(() => _tabIndex = i),
      onOpenMemorial: (m) => _goTo(_Screen.memorialDetail, memorial: m),
      onCreateMemorial: () => _goTo(_Screen.createMemorial),
      onLogout: () {
        setState(() {
          _isLoggedIn = false;
          _tabIndex   = 0;
          _screen     = _Screen.login;
        });
      },
    );
  }
}

// ── Main Shell with TabBar ────────────────────────────────────
class _MainShell extends StatelessWidget {
  final int tabIndex;
  final ValueChanged<int> onTabChanged;
  final Function(Map<String, dynamic>) onOpenMemorial;
  final VoidCallback onCreateMemorial;
  final VoidCallback onLogout;

  const _MainShell({
    required this.tabIndex,
    required this.onTabChanged,
    required this.onOpenMemorial,
    required this.onCreateMemorial,
    required this.onLogout,
  });

  @override
  Widget build(BuildContext context) {
    final pages = [
      HomeScreen(
        onOpenMemorial:  onOpenMemorial,
        onCreateMemorial: onCreateMemorial,
      ),
      _CommunityPlaceholder(),
      ProfileScreen(onLogout: onLogout),
    ];

    return Scaffold(
      body: IndexedStack(index: tabIndex, children: pages),
      bottomNavigationBar: _ErusoTabBar(
        currentIndex: tabIndex,
        onTap: onTabChanged,
      ),
    );
  }
}

// ── Eruso Tab Bar ─────────────────────────────────────────────
class _ErusoTabBar extends StatelessWidget {
  final int currentIndex;
  final ValueChanged<int> onTap;

  const _ErusoTabBar({required this.currentIndex, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        border: const Border(top: BorderSide(color: ErusoColors.ink200, width: 1)),
        boxShadow: [
          BoxShadow(
            color: ErusoColors.navy900.withValues(alpha: 0.06),
            blurRadius: 16,
            offset: const Offset(0, -4),
          ),
        ],
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Row(
            children: [
              _TabItem(
                icon: Icons.spa_outlined,
                activeIcon: Icons.spa,
                label: '내 추모관',
                isActive: currentIndex == 0,
                onTap: () => onTap(0),
              ),
              _TabItem(
                icon: Icons.groups_outlined,
                activeIcon: Icons.groups,
                label: '커뮤니티',
                isActive: currentIndex == 1,
                onTap: () => onTap(1),
              ),
              _TabItem(
                icon: Icons.person_outline,
                activeIcon: Icons.person,
                label: '내 정보',
                isActive: currentIndex == 2,
                onTap: () => onTap(2),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TabItem extends StatelessWidget {
  final IconData icon;
  final IconData activeIcon;
  final String label;
  final bool isActive;
  final VoidCallback onTap;

  const _TabItem({
    required this.icon,
    required this.activeIcon,
    required this.label,
    required this.isActive,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        behavior: HitTestBehavior.opaque,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 6),
              decoration: BoxDecoration(
                color: isActive
                  ? ErusoColors.navy700.withValues(alpha: 0.08)
                  : Colors.transparent,
                borderRadius: ErusoRadius.borderFull,
              ),
              child: Icon(
                isActive ? activeIcon : icon,
                color: isActive ? ErusoColors.navy700 : ErusoColors.ink400,
                size: 22,
              ),
            ),
            const SizedBox(height: 2),
            AnimatedDefaultTextStyle(
              duration: const Duration(milliseconds: 200),
              style: TextStyle(
                fontFamily: 'Pretendard',
                fontSize: 11,
                fontWeight: isActive ? FontWeight.w600 : FontWeight.w400,
                color: isActive ? ErusoColors.navy700 : ErusoColors.ink400,
              ),
              child: Text(label),
            ),
          ],
        ),
      ),
    );
  }
}

// ── Splash Screen ─────────────────────────────────────────────
class _SplashScreen extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          const DecoratedBox(
            decoration: BoxDecoration(gradient: ErusoGradients.hero),
          ),
          // Gold glow accents
          Positioned(
            top: -80, right: -80,
            child: Container(
              width: 300, height: 300,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: ErusoColors.gold600.withValues(alpha: 0.06),
              ),
            ),
          ),
          Positioned(
            bottom: -60, left: -60,
            child: Container(
              width: 240, height: 240,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: ErusoColors.cyan500.withValues(alpha: 0.05),
              ),
            ),
          ),
          Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Image.asset(
                  'assets/images/logo-iruso-personal.png',
                  height: 72,
                  errorBuilder: (_, __, ___) => const Icon(
                    Icons.lens_blur_rounded,
                    color: ErusoColors.cyan500, size: 56),
                ),
                const SizedBox(height: 16),
                Text('이루소',
                  style: ErusoTypography.h1.copyWith(
                    color: ErusoColors.cream100, fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                ErusoOverline('eternal memory · 영원의 기억', color: ErusoColors.gold500),
                const SizedBox(height: 48),
                SizedBox(
                  width: 24, height: 24,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: ErusoColors.gold600.withValues(alpha: 0.7),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ── Community Placeholder ─────────────────────────────────────
class _CommunityPlaceholder extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ErusoColors.cream50,
      body: Stack(
        children: [
          Positioned(
            top: 0, left: 0, right: 0, height: 160,
            child: const DecoratedBox(
              decoration: BoxDecoration(gradient: ErusoGradients.hero),
            ),
          ),
          SafeArea(
            child: Column(
              children: [
                Padding(
                  padding: const EdgeInsets.all(ErusoSpacing.s6),
                  child: Row(
                    children: [
                      Text('커뮤니티',
                        style: ErusoTypography.h3.copyWith(color: Colors.white)),
                    ],
                  ),
                ),
                Expanded(
                  child: Center(
                    child: ErusoCard(
                      padding: const EdgeInsets.all(ErusoSpacing.s10),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 80, height: 80,
                            decoration: BoxDecoration(
                              color: ErusoColors.navy50,
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(Icons.groups_outlined,
                              color: ErusoColors.navy700, size: 40),
                          ),
                          const SizedBox(height: ErusoSpacing.s5),
                          Text('준비 중입니다',
                            style: ErusoTypography.h4.copyWith(color: ErusoColors.ink700)),
                          const SizedBox(height: 8),
                          Text('커뮤니티 기능은 곧 오픈될 예정입니다.',
                            style: ErusoTypography.body.copyWith(color: ErusoColors.ink500),
                            textAlign: TextAlign.center),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
