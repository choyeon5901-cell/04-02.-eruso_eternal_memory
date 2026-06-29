import 'package:flutter/material.dart';
import '../../../core/theme/eruso_tokens.dart';
import '../../../core/widgets/eruso_widgets.dart';
import '../../../core/api/api_client.dart';

const _kKeywords = ['사랑합니다', '그립습니다', '보고 싶습니다', '고맙습니다', '잊지 않겠습니다', '영원히 기억하겠습니다'];

class GuestbookWriteScreen extends StatefulWidget {
  final Map<String, dynamic> memorial;
  final VoidCallback onBack;
  final VoidCallback? onSuccess;

  const GuestbookWriteScreen({
    super.key,
    required this.memorial,
    required this.onBack,
    this.onSuccess,
  });

  @override
  State<GuestbookWriteScreen> createState() => _GuestbookWriteScreenState();
}

class _GuestbookWriteScreenState extends State<GuestbookWriteScreen> {
  final _nameCtrl    = TextEditingController();
  final _msgCtrl     = TextEditingController();
  String _relation   = '';
  bool   _loading    = false;
  // ignore: unused_field
  int    _charCount  = 0;
  int?   _activeKeyword;

  final _relations = ['가족', '친구', '동료', '지인', '기타'];

  @override
  void initState() {
    super.initState();
    _msgCtrl.addListener(() {
      setState(() => _charCount = _msgCtrl.text.length);
    });
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _msgCtrl.dispose();
    super.dispose();
  }

  void _insertKeyword(String keyword) {
    final sel = _msgCtrl.selection;
    final text = _msgCtrl.text;
    final newText = text.isEmpty || sel.start < 0
      ? keyword
      : '${text.substring(0, sel.baseOffset)}$keyword${text.substring(sel.extentOffset)}';
    _msgCtrl.value = TextEditingValue(
      text: newText,
      selection: TextSelection.collapsed(
        offset: (sel.baseOffset >= 0 ? sel.baseOffset : 0) + keyword.length),
    );
  }

  Future<void> _handlePost() async {
    if (_nameCtrl.text.trim().isEmpty) {
      _showMsg('이름을 입력해 주세요.', isError: true);
      return;
    }
    if (_msgCtrl.text.trim().isEmpty) {
      _showMsg('메시지를 입력해 주세요.', isError: true);
      return;
    }
    setState(() => _loading = true);
    try {
      final id = widget.memorial['id']?.toString() ?? '';
      // 원본: postGuestbookGuest() → POST /memorial-rooms/{roomId}/guestbook
      await MemorialApi().postGuestbook(id, {
        'guest_name': _nameCtrl.text.trim(),
        'message':    _msgCtrl.text.trim(),
        'relation':   _relation.isEmpty ? '지인' : _relation,
      });
      _showMsg('메시지가 등록됐습니다. 가족 검토 후 추모록에 공개됩니다.');
      await Future.delayed(const Duration(seconds: 1));
      widget.onSuccess?.call();
      widget.onBack();
    } on ApiException catch (e) {
      _showMsg(e.friendlyMessage, isError: true);
    } catch (_) {
      _showMsg('등록에 실패했습니다. 다시 시도해 주세요.', isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _showMsg(String msg, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg, style: ErusoTypography.bodySm.copyWith(color: Colors.white)),
        backgroundColor: isError ? ErusoColors.danger : ErusoColors.success,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: ErusoRadius.borderMd),
        margin: const EdgeInsets.all(ErusoSpacing.s4),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final name = (widget.memorial['deceased'] as Map?)?['name'] ??
                 widget.memorial['title'] ?? '고인';

    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          // ── Bokeh background ──────────────────────────────
          Image.asset(
            'assets/images/bg-bokeh-candles.jpg',
            fit: BoxFit.cover,
            errorBuilder: (_, __, ___) => const DecoratedBox(
              decoration: BoxDecoration(gradient: ErusoGradients.hero),
            ),
          ),
          // Overlay
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  ErusoColors.navy900.withValues(alpha: 0.65),
                  ErusoColors.navy900.withValues(alpha: 0.85),
                ],
              ),
            ),
          ),

          SafeArea(
            child: Column(
              children: [
                // ── Header ───────────────────────────────────
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    ErusoSpacing.s5, ErusoSpacing.s4, ErusoSpacing.s5, 0),
                  child: Row(
                    children: [
                      GestureDetector(
                        onTap: widget.onBack,
                        child: Container(
                          width: 40, height: 40,
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.1),
                            borderRadius: ErusoRadius.borderFull,
                          ),
                          child: const Icon(Icons.close, color: Colors.white, size: 20),
                        ),
                      ),
                      const Spacer(),
                      Text('$name 님께',
                        style: ErusoTypography.h4.copyWith(color: ErusoColors.cream100)),
                    ],
                  ),
                ),

                // ── Title ────────────────────────────────────
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    ErusoSpacing.s6, ErusoSpacing.s6, ErusoSpacing.s6, ErusoSpacing.s4),
                  child: Column(
                    children: [
                      ErusoOverline('마음을 전해 주세요', color: ErusoColors.gold500),
                      const SizedBox(height: 8),
                      Text('추모 메시지',
                        style: ErusoTypography.h2.copyWith(color: ErusoColors.cream100)),
                      const SizedBox(height: 12),
                      const ErusoDividerGold(),
                      const SizedBox(height: 8),
                      Text('따뜻한 마음이 영원히 간직됩니다.',
                        style: ErusoTypography.caption.copyWith(
                          color: ErusoColors.cream100.withValues(alpha: 0.7))),
                    ],
                  ),
                ),

                // ── Glass Card ────────────────────────────────
                Expanded(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(horizontal: ErusoSpacing.s5),
                    child: Container(
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.88),
                        borderRadius: ErusoRadius.borderXl,
                        border: Border.all(color: Colors.white.withValues(alpha: 0.6)),
                        boxShadow: ErusoShadows.glass,
                      ),
                      padding: const EdgeInsets.all(ErusoSpacing.s6),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          // 추천 표현 chips
                          Text('추천 표현',
                            style: ErusoTypography.label.copyWith(color: ErusoColors.ink600)),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 6, runSpacing: 6,
                            children: _kKeywords.asMap().entries.map((e) {
                              final isActive = _activeKeyword == e.key;
                              return GestureDetector(
                                onTap: () {
                                  setState(() => _activeKeyword = e.key);
                                  _insertKeyword(e.value);
                                },
                                child: AnimatedContainer(
                                  duration: const Duration(milliseconds: 180),
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                                  decoration: BoxDecoration(
                                    color: isActive
                                      ? ErusoColors.lavender100
                                      : ErusoColors.ink100,
                                    borderRadius: ErusoRadius.borderFull,
                                    border: Border.all(
                                      color: isActive
                                        ? ErusoColors.lavender500
                                        : ErusoColors.ink200,
                                    ),
                                  ),
                                  child: Text(e.value,
                                    style: ErusoTypography.caption.copyWith(
                                      color: isActive
                                        ? ErusoColors.lavender500
                                        : ErusoColors.ink600,
                                      fontWeight: isActive ? FontWeight.w600 : FontWeight.w400,
                                    ),
                                  ),
                                ),
                              );
                            }).toList(),
                          ),

                          const SizedBox(height: ErusoSpacing.s5),
                          // Message textarea
                          Container(
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.65),
                              borderRadius: ErusoRadius.borderMd,
                              border: Border.all(color: ErusoColors.ink200),
                            ),
                            child: TextField(
                              controller: _msgCtrl,
                              maxLines: 6,
                              maxLength: 500,
                              decoration: InputDecoration(
                                hintText: '따뜻한 마음을 전해 주세요...',
                                hintStyle: ErusoTypography.body.copyWith(
                                  color: ErusoColors.ink400,
                                  fontStyle: FontStyle.italic,
                                ),
                                border: InputBorder.none,
                                contentPadding: const EdgeInsets.all(ErusoSpacing.s4),
                                counterStyle: ErusoTypography.caption.copyWith(
                                  color: ErusoColors.ink400),
                              ),
                              style: ErusoTypography.body.copyWith(
                                color: ErusoColors.ink700, height: 1.7),
                            ),
                          ),

                          const SizedBox(height: ErusoSpacing.s5),
                          const ErusoDividerGold(),
                          const SizedBox(height: ErusoSpacing.s5),

                          // Name field
                          Text('이름', style: ErusoTypography.label.copyWith(color: ErusoColors.ink600)),
                          const SizedBox(height: 6),
                          TextField(
                            controller: _nameCtrl,
                            decoration: InputDecoration(
                              hintText: '성함을 입력해 주세요',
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
                          ),

                          const SizedBox(height: ErusoSpacing.s4),
                          // Relation
                          Text('관계', style: ErusoTypography.label.copyWith(color: ErusoColors.ink600)),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 6, runSpacing: 6,
                            children: _relations.map((r) {
                              final isActive = _relation == r;
                              return GestureDetector(
                                onTap: () => setState(() => _relation = r),
                                child: AnimatedContainer(
                                  duration: const Duration(milliseconds: 180),
                                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                                  decoration: BoxDecoration(
                                    color: isActive ? ErusoColors.navy700 : Colors.white,
                                    borderRadius: ErusoRadius.borderFull,
                                    border: Border.all(
                                      color: isActive ? ErusoColors.navy700 : ErusoColors.ink200,
                                    ),
                                  ),
                                  child: Text(r,
                                    style: ErusoTypography.label.copyWith(
                                      color: isActive ? Colors.white : ErusoColors.ink600,
                                    ),
                                  ),
                                ),
                              );
                            }).toList(),
                          ),

                          const SizedBox(height: ErusoSpacing.s6),
                          // Submit
                          ErusoPrimaryButton(
                            label: '메시지 등록하기',
                            onPressed: _handlePost,
                            isLoading: _loading,
                            width: double.infinity,
                          ),
                          const SizedBox(height: ErusoSpacing.s3),
                          Center(
                            child: Text('가족 검토 후 추모록에 공개됩니다.',
                              style: ErusoTypography.caption.copyWith(
                                color: ErusoColors.ink400)),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: ErusoSpacing.s5),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
