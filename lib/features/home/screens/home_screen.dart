import 'package:flutter/material.dart';
import '../../../core/theme/eruso_tokens.dart';
import '../../../core/widgets/eruso_widgets.dart';
import '../../../core/api/api_client.dart';

class HomeScreen extends StatefulWidget {
  final Function(Map<String, dynamic>) onOpenMemorial;
  final VoidCallback onCreateMemorial;

  const HomeScreen({
    super.key,
    required this.onOpenMemorial,
    required this.onCreateMemorial,
  });

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  List<Map<String, dynamic>> _memorials = [];
  Map<String, dynamic>? _user;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      // 원본: getMyMemorials() → GET /app/my-memorial
      // 원본: getProfile()    → GET /auth/me
      final memorials = await MemorialApi().getMyMemorials();
      final user      = await AuthApi().getProfile();
      if (mounted) {
        setState(() {
          _memorials = memorials;
          _user      = user;
        });
      }
    } catch (_) {
      // 오프라인/에러 시 빈 상태 유지
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final name = _user?['name'] as String?;

    return Scaffold(
      backgroundColor: ErusoColors.cream50,
      body: RefreshIndicator(
        onRefresh: _load,
        color: ErusoColors.gold600,
        child: CustomScrollView(
          slivers: [
            // ── Hero Header ─────────────────────────────────
            SliverToBoxAdapter(child: _buildHeader(name)),
            // ── Memorials List ───────────────────────────────
            _loading
              ? SliverToBoxAdapter(child: _buildLoading())
              : _memorials.isEmpty
                ? SliverToBoxAdapter(child: _buildEmpty())
                : SliverPadding(
                    padding: const EdgeInsets.all(ErusoSpacing.s4),
                    sliver: SliverList(
                      delegate: SliverChildBuilderDelegate(
                        (ctx, i) => Padding(
                          padding: const EdgeInsets.only(bottom: ErusoSpacing.s3),
                          child: _MemorialCard(
                            memorial: _memorials[i],
                            onTap: () => widget.onOpenMemorial(_memorials[i]),
                          ),
                        ),
                        childCount: _memorials.length,
                      ),
                    ),
                  ),
            const SliverToBoxAdapter(child: SizedBox(height: 80)),
          ],
        ),
      ),

      // ── FAB: 새 추모관 ────────────────────────────────────
      floatingActionButton: FloatingActionButton.extended(
        onPressed: widget.onCreateMemorial,
        backgroundColor: ErusoColors.gold600,
        elevation: 4,
        icon: const Icon(Icons.add, color: Colors.white),
        label: Text('새 추모관',
          style: ErusoTypography.label.copyWith(color: Colors.white, fontWeight: FontWeight.w600)),
      ),
    );
  }

  Widget _buildHeader(String? name) {
    return Stack(
      children: [
        // Background
        SizedBox(
          height: 220,
          child: Stack(
            fit: StackFit.expand,
            children: [
              Image.asset('assets/images/bg-memorial-park.jpg', fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => const DecoratedBox(
                  decoration: BoxDecoration(gradient: ErusoGradients.hero),
                )),
              DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      ErusoColors.navy900.withValues(alpha: 0.72),
                      ErusoColors.navy900.withValues(alpha: 0.88),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),

        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(
              ErusoSpacing.s6, ErusoSpacing.s5, ErusoSpacing.s6, 0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Logo
                Row(
                  children: [
                    Image.asset('assets/images/logo-iruso-personal.png', height: 28,
                      errorBuilder: (_, __, ___) => const Icon(
                        Icons.lens_blur_rounded, color: ErusoColors.cyan500, size: 24),
                    ),
                    const Spacer(),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.12),
                        borderRadius: ErusoRadius.borderFull,
                        border: Border.all(color: Colors.white.withValues(alpha: 0.2)),
                      ),
                      child: Text('이루소',
                        style: ErusoTypography.label.copyWith(color: Colors.white)),
                    ),
                  ],
                ),
                const SizedBox(height: ErusoSpacing.s5),

                // Greeting
                ErusoOverline(
                  name != null ? '$name 님의 공간' : '나의 추모 공간',
                  color: ErusoColors.gold500,
                ),
                const SizedBox(height: 8),
                Text('기억은 가장 오래된\n사랑의 모습입니다.',
                  style: ErusoTypography.h2.copyWith(
                    color: ErusoColors.cream100,
                    fontWeight: FontWeight.w700,
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildLoading() {
    return Padding(
      padding: const EdgeInsets.all(ErusoSpacing.s4),
      child: Column(
        children: List.generate(3, (i) => Padding(
          padding: const EdgeInsets.only(bottom: ErusoSpacing.s3),
          child: Container(
            height: 180,
            decoration: BoxDecoration(
              color: ErusoColors.ink100,
              borderRadius: ErusoRadius.borderLg,
            ),
          ),
        )),
      ),
    );
  }

  Widget _buildEmpty() {
    return Padding(
      padding: const EdgeInsets.all(ErusoSpacing.s8),
      child: Column(
        children: [
          const SizedBox(height: ErusoSpacing.s12),
          Container(
            width: 80, height: 80,
            decoration: BoxDecoration(
              color: ErusoColors.gold100,
              shape: BoxShape.circle,
            ),
            child: const Icon(Icons.spa_outlined, color: ErusoColors.gold600, size: 40),
          ),
          const SizedBox(height: ErusoSpacing.s5),
          Text('아직 추모관이 없습니다',
            style: ErusoTypography.h4.copyWith(color: ErusoColors.ink700)),
          const SizedBox(height: 8),
          Text('오른쪽 아래 버튼을 눌러\n첫 번째 추모관을 만들어 주세요.',
            style: ErusoTypography.body.copyWith(color: ErusoColors.ink500),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: ErusoSpacing.s8),
          ErusoPrimaryButton(
            label: '추모관 만들기',
            onPressed: widget.onCreateMemorial,
            icon: const Icon(Icons.add, color: Colors.white, size: 18),
          ),
        ],
      ),
    );
  }
}

// ── Memorial Card ─────────────────────────────────────────────
class _MemorialCard extends StatelessWidget {
  final Map<String, dynamic> memorial;
  final VoidCallback onTap;

  const _MemorialCard({required this.memorial, required this.onTap});

  String _resolveImg() {
    final u = memorial['image_url'] as String?;
    if (u == null) return '';
    return u.startsWith('http') ? u : '${kBaseUrl}/${u.replaceFirst(RegExp(r'^/'), '')}';
  }

  @override
  Widget build(BuildContext context) {
    final name = (memorial['deceased'] as Map?)?['name'] ??
                 memorial['title'] ?? '추모관';
    final birthDate = (memorial['deceased'] as Map?)?['birth_date'] as String?;
    final deathDate = (memorial['deceased'] as Map?)?['death_date'] as String?;
    final dday      = memorial['d_day'];
    final imgUri    = _resolveImg();

    return GestureDetector(
      onTap: onTap,
      child: Container(
        height: 190,
        decoration: BoxDecoration(
          borderRadius: ErusoRadius.borderLg,
          boxShadow: ErusoShadows.md,
          border: Border.all(
            color: ErusoColors.gold600.withValues(alpha: 0.3), width: 1,
          ),
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          fit: StackFit.expand,
          children: [
            // Background image
            imgUri.isNotEmpty
              ? Image.network(imgUri, fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => const DecoratedBox(
                    decoration: BoxDecoration(gradient: ErusoGradients.hero),
                  ))
              : DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [ErusoColors.navy800, ErusoColors.navy600],
                    ),
                  ),
                  child: Center(
                    child: Icon(Icons.spa_outlined,
                      color: ErusoColors.gold200.withValues(alpha: 0.4), size: 56),
                  ),
                ),

            // Gradient overlay
            DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    Colors.transparent,
                    ErusoColors.navy900.withValues(alpha: 0.85),
                  ],
                  stops: const [0.3, 1.0],
                ),
              ),
            ),

            // Celtic corner decorations
            ..._buildCorners(),

            // Content
            Positioned(
              bottom: 18, left: 18, right: 18,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name as String,
                    style: ErusoTypography.h4.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                      shadows: [Shadow(color: Colors.black54, blurRadius: 4)],
                    ),
                  ),
                  if (birthDate != null || deathDate != null) ...[
                    const SizedBox(height: 4),
                    Text('${birthDate ?? '?'}  —  ${deathDate ?? '?'}',
                      style: ErusoTypography.caption.copyWith(
                        color: Colors.white.withValues(alpha: 0.7),
                      ),
                    ),
                  ],
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      if (dday != null) ...[
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                          decoration: BoxDecoration(
                            color: ErusoColors.gold600.withValues(alpha: 0.88),
                            borderRadius: ErusoRadius.borderFull,
                          ),
                          child: Text('기일 D-$dday',
                            style: ErusoTypography.caption.copyWith(
                              color: ErusoColors.navy900, fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                      ],
                      const Spacer(),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                        decoration: BoxDecoration(
                          border: Border.all(
                            color: ErusoColors.gold600.withValues(alpha: 0.6)),
                          borderRadius: ErusoRadius.borderFull,
                        ),
                        child: Text('추모공간 입장 →',
                          style: ErusoTypography.caption.copyWith(
                            color: ErusoColors.gold400, fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _buildCorners() {
    final color = ErusoColors.gold600.withValues(alpha: 0.7);
    const size = 14.0;
    const w = 2.0;
    return [
      Positioned(top: 10, left: 10, child: _Corner(color, size, w, top: true, left: true)),
      Positioned(top: 10, right: 10, child: _Corner(color, size, w, top: true, left: false)),
      Positioned(bottom: 10, left: 10, child: _Corner(color, size, w, top: false, left: true)),
      Positioned(bottom: 10, right: 10, child: _Corner(color, size, w, top: false, left: false)),
    ];
  }
}

class _Corner extends StatelessWidget {
  final Color color;
  final double size;
  final double width;
  final bool top;
  final bool left;

  const _Corner(this.color, this.size, this.width, {required this.top, required this.left});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size, height: size,
      child: DecoratedBox(
        decoration: BoxDecoration(
          border: Border(
            top: top ? BorderSide(color: color, width: width) : BorderSide.none,
            bottom: !top ? BorderSide(color: color, width: width) : BorderSide.none,
            left: left ? BorderSide(color: color, width: width) : BorderSide.none,
            right: !left ? BorderSide(color: color, width: width) : BorderSide.none,
          ),
        ),
      ),
    );
  }
}
