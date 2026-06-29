import 'package:flutter/material.dart';
import '../../../core/theme/eruso_tokens.dart';
import '../../../core/widgets/eruso_widgets.dart';
import '../../../core/api/api_client.dart';

class MemorialDetailScreen extends StatefulWidget {
  final Map<String, dynamic> memorial;
  final VoidCallback onBack;
  final Function(Map<String, dynamic>) onOpenGuestbook;

  const MemorialDetailScreen({
    super.key,
    required this.memorial,
    required this.onBack,
    required this.onOpenGuestbook,
  });

  @override
  State<MemorialDetailScreen> createState() => _MemorialDetailScreenState();
}

class _MemorialDetailScreenState extends State<MemorialDetailScreen>
    with TickerProviderStateMixin {
  late TabController _tabCtrl;
  List<Map<String, dynamic>> _photos   = [];
  List<Map<String, dynamic>> _messages = [];
  // ignore: unused_field
  bool _loading = true;
  int  _candleCount = 0;
  bool _lit = false;

  // Candle animation
  late final AnimationController _candleCtrl;
  late final Animation<double> _candleAnim;

  @override
  void initState() {
    super.initState();
    _tabCtrl = TabController(length: 3, vsync: this);
    _candleCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1500),
    )..repeat(reverse: true);
    _candleAnim = Tween<double>(begin: 0.85, end: 1.0).animate(
      CurvedAnimation(parent: _candleCtrl, curve: Curves.easeInOut),
    );
    _loadData();
  }

  @override
  void dispose() {
    _tabCtrl.dispose();
    _candleCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() => _loading = true);
    try {
      final id = widget.memorial['id']?.toString() ?? '';
      // 원본: getMemorialPhotos(roomId) → GET /app/memorial/{roomId}/photos
      // 원본: getGuestbook(roomId)      → GET /memorial-rooms/{roomId}/guestbook
      final photos    = await MemorialApi().getPhotos(id);
      final guestbook = await MemorialApi().getGuestbook(id);
      if (mounted) {
        setState(() {
          _photos      = photos;
          _messages    = guestbook;
          _candleCount = _photos.length + _messages.length + 1;
        });
      }
    } catch (_) {
      if (mounted) setState(() { _candleCount = 3; });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _resolveImg(String? u) {
    if (u == null || u.isEmpty) return '';
    return u.startsWith('http') ? u : '$kBaseUrl/${u.replaceFirst(RegExp(r'^/'), '')}';
  }

  @override
  Widget build(BuildContext context) {
    final deceased = widget.memorial['deceased'] as Map? ?? {};
    final name = deceased['name'] ?? widget.memorial['title'] ?? '추모관';
    final birthDate = deceased['birth_date'] as String?;
    final deathDate = deceased['death_date'] as String?;
    final motto = deceased['motto'] ?? deceased['description'];
    final imgUrl = _resolveImg(widget.memorial['image_url'] as String?);

    return Scaffold(
      backgroundColor: ErusoColors.cream50,
      body: NestedScrollView(
        headerSliverBuilder: (ctx, innerBoxIsScrolled) => [
          // ── App Bar with hero ─────────────────────────────
          SliverAppBar(
            expandedHeight: 280,
            pinned: true,
            backgroundColor: ErusoColors.navy900,
            leading: GestureDetector(
              onTap: widget.onBack,
              child: Container(
                margin: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.3),
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.arrow_back_ios_new, color: Colors.white, size: 18),
              ),
            ),
            actions: [
              IconButton(
                icon: const Icon(Icons.share_outlined, color: Colors.white),
                onPressed: () {},
              ),
              const SizedBox(width: 4),
            ],
            flexibleSpace: FlexibleSpaceBar(
              background: Stack(
                fit: StackFit.expand,
                children: [
                  // Background
                  imgUrl.isNotEmpty
                    ? Image.network(imgUrl, fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => const DecoratedBox(
                          decoration: BoxDecoration(gradient: ErusoGradients.hero),
                        ))
                    : const DecoratedBox(
                        decoration: BoxDecoration(gradient: ErusoGradients.hero),
                      ),
                  // Overlay
                  DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [
                          Colors.transparent,
                          ErusoColors.navy900.withValues(alpha: 0.9),
                        ],
                        stops: const [0.3, 1.0],
                      ),
                    ),
                  ),
                  // Profile info
                  Positioned(
                    bottom: 24, left: 20, right: 20,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(name as String,
                          style: ErusoTypography.h1.copyWith(
                            color: ErusoColors.cream100,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        if (birthDate != null || deathDate != null) ...[
                          const SizedBox(height: 6),
                          Text('${birthDate ?? '?'}  —  ${deathDate ?? '?'}',
                            style: ErusoTypography.body.copyWith(
                              color: ErusoColors.gold400,
                            ),
                          ),
                        ],
                        if (motto != null) ...[
                          const SizedBox(height: 12),
                          const ErusoDividerGold(),
                          const SizedBox(height: 10),
                          Text('"$motto"',
                            style: ErusoTypography.bodySm.copyWith(
                              color: Colors.white.withValues(alpha: 0.8),
                              fontStyle: FontStyle.italic,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),

          // ── Stats bar ─────────────────────────────────────
          SliverToBoxAdapter(
            child: Container(
              color: Colors.white,
              padding: const EdgeInsets.symmetric(
                horizontal: ErusoSpacing.s6, vertical: ErusoSpacing.s4),
              child: Row(
                children: [
                  _StatItem(icon: Icons.spa_outlined, label: '추모', value: '$_candleCount'),
                  _divider(),
                  _StatItem(icon: Icons.chat_bubble_outline, label: '메시지', value: '${_messages.length}'),
                  _divider(),
                  _StatItem(icon: Icons.photo_library_outlined, label: '사진', value: '${_photos.length}'),
                ],
              ),
            ),
          ),

          // ── Tab Bar ───────────────────────────────────────
          SliverPersistentHeader(
            pinned: true,
            delegate: _TabBarDelegate(
              TabBar(
                controller: _tabCtrl,
                indicatorColor: ErusoColors.gold600,
                indicatorWeight: 2.5,
                labelColor: ErusoColors.navy700,
                unselectedLabelColor: ErusoColors.ink400,
                labelStyle: ErusoTypography.label.copyWith(fontWeight: FontWeight.w600),
                unselectedLabelStyle: ErusoTypography.label,
                tabs: const [
                  Tab(text: '추모공간'),
                  Tab(text: '방명록'),
                  Tab(text: '사진첩'),
                ],
              ),
            ),
          ),
        ],

        body: TabBarView(
          controller: _tabCtrl,
          children: [
            _MemorialTab(
              candleCount: _candleCount,
              candleAnim: _candleAnim,
              lit: _lit,
              onLight: () => setState(() { _lit = !_lit; if (_lit) _candleCount++; }),
              memorial: widget.memorial,
              onGuestbook: () => widget.onOpenGuestbook(widget.memorial),
            ),
            _GuestbookTab(
              messages: _messages,
              onRefresh: _loadData,
              onWrite: () => widget.onOpenGuestbook(widget.memorial),
            ),
            _PhotoTab(photos: _photos, resolveImg: _resolveImg),
          ],
        ),
      ),
    );
  }

  Widget _divider() => Container(
    width: 1, height: 32, color: ErusoColors.ink200,
    margin: const EdgeInsets.symmetric(horizontal: ErusoSpacing.s5),
  );
}

// ── Stat Item ─────────────────────────────────────────────────
class _StatItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _StatItem({required this.icon, required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        children: [
          Icon(icon, color: ErusoColors.navy700, size: 20),
          const SizedBox(height: 4),
          Text(value,
            style: ErusoTypography.h4.copyWith(color: ErusoColors.navy700)),
          Text(label,
            style: ErusoTypography.caption.copyWith(color: ErusoColors.ink500)),
        ],
      ),
    );
  }
}

// ── Tab Bar Delegate ──────────────────────────────────────────
class _TabBarDelegate extends SliverPersistentHeaderDelegate {
  final TabBar _tabBar;
  const _TabBarDelegate(this._tabBar);

  @override
  double get minExtent => _tabBar.preferredSize.height;
  @override
  double get maxExtent => _tabBar.preferredSize.height;

  @override
  Widget build(_, double shrinkOffset, bool __) {
    return Container(
      color: Colors.white,
      child: _tabBar,
    );
  }

  @override
  bool shouldRebuild(_TabBarDelegate old) => false;
}

// ── Memorial Space Tab ────────────────────────────────────────
class _MemorialTab extends StatelessWidget {
  final int candleCount;
  final Animation<double> candleAnim;
  final bool lit;
  final VoidCallback onLight;
  final Map<String, dynamic> memorial;
  final VoidCallback onGuestbook;

  const _MemorialTab({
    required this.candleCount,
    required this.candleAnim,
    required this.lit,
    required this.onLight,
    required this.memorial,
    required this.onGuestbook,
  });

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(ErusoSpacing.s4),
      child: Column(
        children: [
          const SizedBox(height: ErusoSpacing.s4),
          // Candle area
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(
              vertical: ErusoSpacing.s8, horizontal: ErusoSpacing.s6),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [ErusoColors.navy900, ErusoColors.navy800],
              ),
              borderRadius: ErusoRadius.borderLg,
              boxShadow: ErusoShadows.md,
            ),
            child: Column(
              children: [
                // Candles
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: List.generate(3, (i) => Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    child: AnimatedBuilder(
                      animation: candleAnim,
                      builder: (_, __) => Transform.scale(
                        scale: i == 1 ? candleAnim.value : 1.0,
                        child: Column(
                          children: [
                            Container(
                              width: 3, height: i == 1 ? 48 : 36,
                              decoration: BoxDecoration(
                                color: ErusoColors.cream200,
                                borderRadius: ErusoRadius.borderFull,
                              ),
                            ),
                            const SizedBox(height: 4),
                            // Flame
                            if (lit || i != 1)
                              Container(
                                width: i == 1 ? 14 : 10,
                                height: i == 1 ? 20 : 14,
                                decoration: BoxDecoration(
                                  gradient: LinearGradient(
                                    begin: Alignment.topCenter,
                                    end: Alignment.bottomCenter,
                                    colors: [
                                      ErusoColors.gold400,
                                      ErusoColors.gold600.withValues(alpha: 0.4),
                                    ],
                                  ),
                                  borderRadius: const BorderRadius.only(
                                    topLeft: Radius.circular(999),
                                    topRight: Radius.circular(999),
                                    bottomLeft: Radius.circular(4),
                                    bottomRight: Radius.circular(4),
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: ErusoColors.gold600.withValues(alpha: 0.6),
                                      blurRadius: 10,
                                    ),
                                  ],
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  )),
                ),
                const SizedBox(height: ErusoSpacing.s5),
                ErusoOverline('$candleCount 분이 함께하고 있습니다', color: ErusoColors.gold500),
                const SizedBox(height: ErusoSpacing.s8),
                // Action buttons
                Row(
                  children: [
                    Expanded(
                      child: GestureDetector(
                        onTap: onLight,
                        child: Container(
                          height: 52,
                          decoration: BoxDecoration(
                            color: lit
                              ? ErusoColors.gold600
                              : Colors.white.withValues(alpha: 0.08),
                            borderRadius: ErusoRadius.borderSm,
                            border: Border.all(
                              color: lit
                                ? ErusoColors.gold600
                                : ErusoColors.gold600.withValues(alpha: 0.4),
                            ),
                            boxShadow: lit ? ErusoShadows.gold : null,
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Icon(Icons.local_fire_department_outlined,
                                color: Colors.white, size: 18),
                              const SizedBox(width: 6),
                              Text(lit ? '향불 켜짐' : '향불 켜기',
                                style: ErusoTypography.label.copyWith(color: Colors.white)),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: GestureDetector(
                        onTap: onGuestbook,
                        child: Container(
                          height: 52,
                          decoration: BoxDecoration(
                            color: ErusoColors.gold600,
                            borderRadius: ErusoRadius.borderSm,
                            boxShadow: ErusoShadows.gold,
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Icon(Icons.edit_outlined, color: Colors.white, size: 18),
                              const SizedBox(width: 6),
                              Text('메시지 남기기',
                                style: ErusoTypography.label.copyWith(color: Colors.white)),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          const SizedBox(height: ErusoSpacing.s5),
          // Info card
          ErusoCard(
            padding: const EdgeInsets.all(ErusoSpacing.s5),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('고인 정보',
                  style: ErusoTypography.label.copyWith(
                    color: ErusoColors.navy700, fontWeight: FontWeight.w600)),
                const SizedBox(height: ErusoSpacing.s3),
                const ErusoDividerGold(),
                const SizedBox(height: ErusoSpacing.s3),
                _infoRow('이름', (memorial['deceased'] as Map?)?['name'] ?? '-'),
                _infoRow('생년월일', (memorial['deceased'] as Map?)?['birth_date'] ?? '-'),
                _infoRow('소천일', (memorial['deceased'] as Map?)?['death_date'] ?? '-'),
                _infoRow('관계', (memorial['deceased'] as Map?)?['relation'] ?? '-'),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _infoRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 7),
      child: Row(
        children: [
          SizedBox(
            width: 72,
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
}

// ── Guestbook Tab ─────────────────────────────────────────────
class _GuestbookTab extends StatelessWidget {
  final List<Map<String, dynamic>> messages;
  final Future<void> Function() onRefresh;
  final VoidCallback onWrite;

  const _GuestbookTab({
    required this.messages,
    required this.onRefresh,
    required this.onWrite,
  });

  static const _avatarColors = [
    ErusoColors.lavender500,
    ErusoColors.sage500,
    ErusoColors.rose500,
    ErusoColors.gold500,
    ErusoColors.navy500,
    ErusoColors.warning,
  ];

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: onRefresh,
      color: ErusoColors.gold600,
      child: ListView(
        padding: const EdgeInsets.all(ErusoSpacing.s4),
        children: [
          // Write button
          Padding(
            padding: const EdgeInsets.only(bottom: ErusoSpacing.s4),
            child: ErusoPrimaryButton(
              label: '메시지 남기기',
              onPressed: onWrite,
              icon: const Icon(Icons.edit_outlined, color: Colors.white, size: 18),
              width: double.infinity,
            ),
          ),

          if (messages.isEmpty)
            Center(
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: ErusoSpacing.s12),
                child: Column(
                  children: [
                    Icon(Icons.chat_bubble_outline, color: ErusoColors.ink300, size: 48),
                    const SizedBox(height: 12),
                    Text('아직 방명록이 없습니다',
                      style: ErusoTypography.body.copyWith(color: ErusoColors.ink400)),
                  ],
                ),
              ),
            )
          else
            ...messages.asMap().entries.map((e) {
              final i = e.key;
              final msg = e.value;
              final avatarColor = _avatarColors[i % _avatarColors.length];
              final authorName = msg['guest_name'] ?? msg['author_name'] ?? '익명';
              final content = msg['message'] ?? msg['content'] ?? '';
              final relation = msg['relation'] as String?;

              return Padding(
                padding: const EdgeInsets.only(bottom: ErusoSpacing.s3),
                child: ErusoCard(
                  padding: const EdgeInsets.all(ErusoSpacing.s5),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            width: 36, height: 36,
                            decoration: BoxDecoration(
                              color: avatarColor,
                              shape: BoxShape.circle,
                            ),
                            child: Center(
                              child: Text(
                                (authorName as String).isNotEmpty
                                  ? authorName[0] : '?',
                                style: ErusoTypography.label.copyWith(color: Colors.white),
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(authorName,
                                style: ErusoTypography.label.copyWith(
                                  color: ErusoColors.ink700, fontWeight: FontWeight.w600)),
                              if (relation != null)
                                Text(relation,
                                  style: ErusoTypography.caption.copyWith(
                                    color: ErusoColors.ink400)),
                            ],
                          ),
                          const Spacer(),
                          Text(
                            _formatDate(msg['created_at'] as String?),
                            style: ErusoTypography.caption.copyWith(color: ErusoColors.ink400),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Text(content as String,
                        style: ErusoTypography.body.copyWith(
                          color: ErusoColors.ink700,
                          height: 1.7,
                        ),
                      ),
                    ],
                  ),
                ),
              );
            }),
        ],
      ),
    );
  }

  String _formatDate(String? iso) {
    if (iso == null) return '';
    try {
      final d = DateTime.parse(iso);
      return '${d.month}/${d.day}';
    } catch (_) { return ''; }
  }
}

// ── Photo Tab ─────────────────────────────────────────────────
class _PhotoTab extends StatelessWidget {
  final List<Map<String, dynamic>> photos;
  final String Function(String?) resolveImg;

  const _PhotoTab({required this.photos, required this.resolveImg});

  @override
  Widget build(BuildContext context) {
    if (photos.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.photo_library_outlined, color: ErusoColors.ink300, size: 48),
            const SizedBox(height: 12),
            Text('사진이 없습니다',
              style: ErusoTypography.body.copyWith(color: ErusoColors.ink400)),
          ],
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.all(8),
      child: GridView.builder(
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 3, crossAxisSpacing: 4, mainAxisSpacing: 4,
        ),
        itemCount: photos.length,
        itemBuilder: (ctx, i) {
          final uri = resolveImg(photos[i]['url'] as String? ?? photos[i]['file_path'] as String?);
          return ClipRRect(
            borderRadius: ErusoRadius.borderSm,
            child: uri.isNotEmpty
              ? Image.network(uri, fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => Container(
                    color: ErusoColors.ink100,
                    child: const Icon(Icons.broken_image_outlined,
                      color: ErusoColors.ink300, size: 28),
                  ))
              : Container(
                  color: ErusoColors.ink100,
                  child: const Icon(Icons.photo_outlined,
                    color: ErusoColors.ink300, size: 28),
                ),
          );
        },
      ),
    );
  }
}
