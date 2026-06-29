import 'package:flutter/material.dart';
import '../../../core/theme/eruso_tokens.dart';
import '../../../core/widgets/eruso_widgets.dart';
import '../../../core/api/api_client.dart';

class CreateMemorialScreen extends StatefulWidget {
  final VoidCallback onBack;
  final VoidCallback onSuccess;

  const CreateMemorialScreen({
    super.key,
    required this.onBack,
    required this.onSuccess,
  });

  @override
  State<CreateMemorialScreen> createState() => _CreateMemorialScreenState();
}

class _CreateMemorialScreenState extends State<CreateMemorialScreen> {
  final _nameCtrl  = TextEditingController();
  final _birthCtrl = TextEditingController();
  final _deathCtrl = TextEditingController();
  final _descCtrl  = TextEditingController();
  String _relation = '';
  String _template = 'classic';
  bool   _loading  = false;
  int    _step     = 0; // 0: 고인 정보, 1: 템플릿 선택

  final _relations = ['부친', '모친', '배우자', '조부', '조모', '자녀', '형제', '기타'];

  final _templates = [
    {'id': 'classic', 'name': '클래식', 'desc': '세피아 톤의 격조', 'accent': ErusoColors.gold700,
     'image': 'assets/images/template-classic.jpg'},
    {'id': 'modern',  'name': '모던',   'desc': '미니멀한 흑백의 현대성', 'accent': ErusoColors.navy900,
     'image': 'assets/images/template-modern.jpg'},
    {'id': 'garden',  'name': '가든',   'desc': '수채화 보태니컬의 위로', 'accent': ErusoColors.sage500,
     'image': 'assets/images/template-garden.jpg'},
    {'id': 'minimal', 'name': '미니멀', 'desc': '여백과 선의 평온', 'accent': ErusoColors.ink500,
     'image': 'assets/images/template-minimal.jpg'},
  ];

  @override
  void dispose() {
    _nameCtrl.dispose();
    _birthCtrl.dispose();
    _deathCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleCreate() async {
    if (_nameCtrl.text.trim().isEmpty) {
      _showError('고인 성함을 입력해 주세요.');
      return;
    }
    setState(() => _loading = true);
    try {
      // 원본: createMemorial(data) → POST /app/memorial/create
      await MemorialApi().createMemorial({
        'deceased_name':       _nameCtrl.text.trim(),
        if (_birthCtrl.text.trim().isNotEmpty)
          'deceased_birth_date': _birthCtrl.text.trim(),
        if (_deathCtrl.text.trim().isNotEmpty)
          'deceased_death_date': _deathCtrl.text.trim(),
        if (_relation.isNotEmpty)
          'deceased_relation': _relation,
        if (_descCtrl.text.trim().isNotEmpty)
          'room_description': _descCtrl.text.trim(),
        'template': _template,
      });
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('${_nameCtrl.text.trim()}님의 추모관이 만들어졌습니다.',
              style: ErusoTypography.bodySm.copyWith(color: Colors.white)),
            backgroundColor: ErusoColors.success,
            behavior: SnackBarBehavior.floating,
            shape: RoundedRectangleBorder(borderRadius: ErusoRadius.borderMd),
            margin: const EdgeInsets.all(ErusoSpacing.s4),
          ),
        );
        widget.onSuccess();
      }
    } catch (_) {
      _showError('추모관 생성에 실패했습니다.');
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
          // Top gradient
          Positioned(
            top: 0, left: 0, right: 0, height: 180,
            child: const DecoratedBox(
              decoration: BoxDecoration(gradient: ErusoGradients.hero),
            ),
          ),

          SafeArea(
            child: Column(
              children: [
                // Header
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    ErusoSpacing.s5, ErusoSpacing.s4, ErusoSpacing.s5, ErusoSpacing.s5),
                  child: Row(
                    children: [
                      GestureDetector(
                        onTap: _step == 0 ? widget.onBack : () => setState(() => _step = 0),
                        child: Row(
                          children: [
                            const Icon(Icons.arrow_back_ios, color: Colors.white, size: 16),
                            Text(_step == 0 ? '취소' : '이전',
                              style: ErusoTypography.label.copyWith(color: Colors.white)),
                          ],
                        ),
                      ),
                      const Spacer(),
                      Text(_step == 0 ? '고인 정보 입력' : '템플릿 선택',
                        style: ErusoTypography.h4.copyWith(color: Colors.white)),
                      const Spacer(),
                      // Step indicator
                      Row(children: [
                        _StepDot(active: _step == 0, done: _step > 0),
                        Container(width: 16, height: 1,
                          color: Colors.white.withValues(alpha: 0.3)),
                        _StepDot(active: _step == 1, done: false),
                      ]),
                    ],
                  ),
                ),

                Expanded(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(horizontal: ErusoSpacing.s5),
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

  Widget _buildStep0() {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: ErusoRadius.borderXl,
        boxShadow: ErusoShadows.xl,
      ),
      padding: const EdgeInsets.all(ErusoSpacing.s8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 48, height: 48,
                decoration: BoxDecoration(
                  color: ErusoColors.gold100,
                  borderRadius: ErusoRadius.borderMd,
                ),
                child: const Icon(Icons.spa_outlined, color: ErusoColors.gold600, size: 24),
              ),
              const SizedBox(width: 14),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('고인 정보', style: ErusoTypography.h4.copyWith(color: ErusoColors.ink900)),
                  Text('소중한 분을 기억하기 위한 정보입니다.',
                    style: ErusoTypography.caption.copyWith(color: ErusoColors.ink500)),
                ],
              ),
            ],
          ),
          const SizedBox(height: ErusoSpacing.s6),
          const ErusoDividerGold(),
          const SizedBox(height: ErusoSpacing.s6),

          _label('고인 성함 *'),
          _textField(_nameCtrl, '성함을 입력해 주세요'),
          const SizedBox(height: ErusoSpacing.s5),

          _label('관계'),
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
                    color: isActive ? ErusoColors.navy700 : ErusoColors.cream50,
                    borderRadius: ErusoRadius.borderFull,
                    border: Border.all(
                      color: isActive ? ErusoColors.navy700 : ErusoColors.ink200),
                  ),
                  child: Text(r,
                    style: ErusoTypography.label.copyWith(
                      color: isActive ? Colors.white : ErusoColors.ink600)),
                ),
              );
            }).toList(),
          ),
          const SizedBox(height: ErusoSpacing.s5),

          _label('생년월일 (선택)'),
          _textField(_birthCtrl, '예: 1940-01-01'),
          const SizedBox(height: ErusoSpacing.s5),

          _label('소천일 (선택)'),
          _textField(_deathCtrl, '예: 2024-03-15'),
          const SizedBox(height: ErusoSpacing.s5),

          _label('추모관 설명 (선택)'),
          TextField(
            controller: _descCtrl,
            maxLines: 3,
            decoration: InputDecoration(
              hintText: '고인에 대한 간단한 소개를 입력해 주세요',
              border: OutlineInputBorder(
                borderRadius: ErusoRadius.borderSm,
                borderSide: const BorderSide(color: ErusoColors.ink200),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: ErusoRadius.borderSm,
                borderSide: const BorderSide(color: ErusoColors.navy700, width: 2),
              ),
            ),
          ),
          const SizedBox(height: ErusoSpacing.s8),

          ErusoNavyButton(
            label: '다음 — 템플릿 선택',
            onPressed: () {
              if (_nameCtrl.text.trim().isEmpty) {
                _showError('고인 성함을 입력해 주세요.');
                return;
              }
              setState(() => _step = 1);
            },
            width: double.infinity,
          ),
          const SizedBox(height: ErusoSpacing.s2),
        ],
      ),
    );
  }

  Widget _buildStep1() {
    return Column(
      children: [
        Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: ErusoRadius.borderXl,
            boxShadow: ErusoShadows.lg,
          ),
          padding: const EdgeInsets.all(ErusoSpacing.s6),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('템플릿을 선택해 주세요',
                style: ErusoTypography.h4.copyWith(color: ErusoColors.ink900)),
              const SizedBox(height: 4),
              Text('추모관의 시각적 스타일을 선택합니다.',
                style: ErusoTypography.caption.copyWith(color: ErusoColors.ink500)),
            ],
          ),
        ),
        const SizedBox(height: ErusoSpacing.s4),

        GridView.count(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          crossAxisCount: 2,
          crossAxisSpacing: ErusoSpacing.s3,
          mainAxisSpacing: ErusoSpacing.s3,
          childAspectRatio: 0.75,
          children: _templates.map((t) {
            final isSelected = _template == t['id'];
            final accent = t['accent'] as Color;
            return GestureDetector(
              onTap: () => setState(() => _template = t['id'] as String),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 240),
                curve: Curves.easeOutCubic,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: ErusoRadius.borderLg,
                  border: Border.all(
                    color: isSelected ? accent : ErusoColors.ink200,
                    width: isSelected ? 2 : 1,
                  ),
                  boxShadow: isSelected ? ErusoShadows.lg : ErusoShadows.sm,
                ),
                transform: isSelected
                  ? (Matrix4.identity()..translate(0.0, -4.0))
                  : Matrix4.identity(),
                clipBehavior: Clip.antiAlias,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          Image.asset(t['image'] as String, fit: BoxFit.cover,
                            errorBuilder: (_, __, ___) => Container(color: ErusoColors.ink100)),
                          if (isSelected)
                            Positioned(
                              top: 8, right: 8,
                              child: Container(
                                width: 28, height: 28,
                                decoration: BoxDecoration(
                                  color: accent,
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(Icons.check, color: Colors.white, size: 16),
                              ),
                            ),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.all(ErusoSpacing.s3),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(t['name'] as String,
                            style: ErusoTypography.label.copyWith(
                              color: ErusoColors.ink900,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(t['desc'] as String,
                            style: ErusoTypography.caption.copyWith(color: ErusoColors.ink500)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            );
          }).toList(),
        ),

        const SizedBox(height: ErusoSpacing.s6),
        ErusoPrimaryButton(
          label: '추모관 만들기',
          onPressed: _handleCreate,
          isLoading: _loading,
          width: double.infinity,
          icon: const Icon(Icons.spa_outlined, color: Colors.white, size: 18),
        ),
        const SizedBox(height: ErusoSpacing.s8),
      ],
    );
  }

  Widget _label(String text) => Padding(
    padding: const EdgeInsets.only(bottom: 6),
    child: Text(text, style: ErusoTypography.label.copyWith(color: ErusoColors.ink600)),
  );

  Widget _textField(TextEditingController ctrl, String hint) {
    return TextField(
      controller: ctrl,
      decoration: InputDecoration(
        hintText: hint,
        border: OutlineInputBorder(
          borderRadius: ErusoRadius.borderSm,
          borderSide: const BorderSide(color: ErusoColors.ink200),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: ErusoRadius.borderSm,
          borderSide: const BorderSide(color: ErusoColors.navy700, width: 2),
        ),
      ),
    );
  }
}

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
          color: active ? ErusoColors.gold600 : Colors.white.withValues(alpha: 0.5)),
      ),
      child: done
        ? const Icon(Icons.check, color: Colors.white, size: 12)
        : null,
    );
  }
}
