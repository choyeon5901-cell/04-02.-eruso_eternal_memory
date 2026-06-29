// ============================================================
// eruso 공통 위젯 모음
// ============================================================

import 'package:flutter/material.dart';
import '../theme/eruso_tokens.dart';

// ── Gold Divider ─────────────────────────────────────────────
class ErusoDividerGold extends StatelessWidget {
  final double height;
  const ErusoDividerGold({super.key, this.height = 1.0});

  @override
  Widget build(BuildContext context) {
    return Container(
      height: height,
      decoration: const BoxDecoration(
        gradient: ErusoGradients.dividerGold,
      ),
    );
  }
}

// ── Overline Label ───────────────────────────────────────────
class ErusoOverline extends StatelessWidget {
  final String text;
  final Color color;
  const ErusoOverline(this.text, {super.key, this.color = ErusoColors.gold700});

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      style: ErusoTypography.overline.copyWith(color: color, letterSpacing: 2.0),
    );
  }
}

// ── Glass Card ───────────────────────────────────────────────
class ErusoGlassCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry? padding;
  final double? borderRadius;

  const ErusoGlassCard({
    super.key,
    required this.child,
    this.padding,
    this.borderRadius,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: ErusoColors.glassWhite,
        borderRadius: BorderRadius.circular(borderRadius ?? ErusoRadius.lg),
        border: Border.all(color: ErusoColors.glassBorder, width: 1),
        boxShadow: ErusoShadows.glass,
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(borderRadius ?? ErusoRadius.lg),
        child: BackdropFilter(
          filter: ColorFilter.mode(
            Colors.white.withValues(alpha: 0.0),
            BlendMode.srcOver,
          ),
          child: Padding(
            padding: padding ?? const EdgeInsets.all(ErusoSpacing.s8),
            child: child,
          ),
        ),
      ),
    );
  }
}

// ── White Card ────────────────────────────────────────────────
class ErusoCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry? padding;
  final VoidCallback? onTap;
  final List<BoxShadow>? shadows;

  const ErusoCard({
    super.key,
    required this.child,
    this.padding,
    this.onTap,
    this.shadows,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: ErusoRadius.borderLg,
          border: Border.all(color: ErusoColors.ink200.withValues(alpha: 0.5)),
          boxShadow: shadows ?? ErusoShadows.md,
        ),
        child: ClipRRect(
          borderRadius: ErusoRadius.borderLg,
          child: Padding(
            padding: padding ?? const EdgeInsets.all(ErusoSpacing.s6),
            child: child,
          ),
        ),
      ),
    );
  }
}

// ── Primary Button (Gold) ────────────────────────────────────
class ErusoPrimaryButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final Widget? icon;
  final bool isLoading;
  final double? width;

  const ErusoPrimaryButton({
    super.key,
    required this.label,
    this.onPressed,
    this.icon,
    this.isLoading = false,
    this.width,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      height: 52,
      child: ElevatedButton(
        onPressed: isLoading ? null : onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: ErusoColors.gold600,
          foregroundColor: Colors.white,
          elevation: 0,
          shadowColor: Colors.transparent,
          shape: RoundedRectangleBorder(borderRadius: ErusoRadius.borderSm),
        ).copyWith(
          overlayColor: WidgetStateProperty.resolveWith((_) =>
            ErusoColors.gold700.withValues(alpha: 0.2)),
        ),
        child: isLoading
          ? const SizedBox(
              width: 20, height: 20,
              child: CircularProgressIndicator(
                strokeWidth: 2, color: Colors.white,
              ),
            )
          : Row(
              mainAxisAlignment: MainAxisAlignment.center,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (icon != null) ...[icon!, const SizedBox(width: 8)],
                Text(label, style: ErusoTypography.button),
              ],
            ),
      ),
    );
  }
}

// ── Navy Button ───────────────────────────────────────────────
class ErusoNavyButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final Widget? icon;
  final bool isLoading;
  final double? width;

  const ErusoNavyButton({
    super.key,
    required this.label,
    this.onPressed,
    this.icon,
    this.isLoading = false,
    this.width,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      height: 52,
      child: ElevatedButton(
        onPressed: isLoading ? null : onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: ErusoColors.navy700,
          foregroundColor: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(borderRadius: ErusoRadius.borderSm),
        ),
        child: isLoading
          ? const SizedBox(
              width: 20, height: 20,
              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
            )
          : Row(
              mainAxisAlignment: MainAxisAlignment.center,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (icon != null) ...[icon!, const SizedBox(width: 8)],
                Text(label, style: ErusoTypography.button),
              ],
            ),
      ),
    );
  }
}

// ── Ghost Button ─────────────────────────────────────────────
class ErusoGhostButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final double? width;

  const ErusoGhostButton({
    super.key,
    required this.label,
    this.onPressed,
    this.width,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      height: 52,
      child: OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          foregroundColor: ErusoColors.navy700,
          side: const BorderSide(color: ErusoColors.navy100, width: 1.5),
          shape: RoundedRectangleBorder(borderRadius: ErusoRadius.borderSm),
        ),
        child: Text(label, style: ErusoTypography.button),
      ),
    );
  }
}

// ── Pill Chip ─────────────────────────────────────────────────
class ErusoChip extends StatelessWidget {
  final String label;
  final bool isActive;
  final VoidCallback? onTap;
  final Color? activeColor;

  const ErusoChip({
    super.key,
    required this.label,
    this.isActive = false,
    this.onTap,
    this.activeColor,
  });

  @override
  Widget build(BuildContext context) {
    final ac = activeColor ?? ErusoColors.lavender500;
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        decoration: BoxDecoration(
          color: isActive ? ac : Colors.white,
          borderRadius: ErusoRadius.borderFull,
          border: Border.all(
            color: isActive ? ac : ErusoColors.ink200,
            width: 1.5,
          ),
          boxShadow: isActive ? ErusoShadows.sm : ErusoShadows.xs,
        ),
        child: Text(
          label,
          style: ErusoTypography.label.copyWith(
            color: isActive ? Colors.white : ErusoColors.ink600,
          ),
        ),
      ),
    );
  }
}

// ── Status Badge ─────────────────────────────────────────────
class ErusoStatusBadge extends StatelessWidget {
  final String label;
  final Color color;
  final Color? textColor;

  const ErusoStatusBadge({
    super.key,
    required this.label,
    required this.color,
    this.textColor,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: ErusoRadius.borderFull,
        border: Border.all(color: color.withValues(alpha: 0.3)),
      ),
      child: Text(
        label,
        style: ErusoTypography.caption.copyWith(
          color: textColor ?? color,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

// ── Hero Banner ──────────────────────────────────────────────
class ErusoHeroBanner extends StatelessWidget {
  final double height;
  final Widget child;
  final String? imageAsset;
  final double overlayOpacity;

  const ErusoHeroBanner({
    super.key,
    required this.child,
    this.height = 260,
    this.imageAsset,
    this.overlayOpacity = 0.65,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: height,
      child: Stack(
        fit: StackFit.expand,
        children: [
          // Background gradient or image
          if (imageAsset != null)
            Image.asset(imageAsset!, fit: BoxFit.cover)
          else
            DecoratedBox(
              decoration: const BoxDecoration(gradient: ErusoGradients.hero),
              child: const SizedBox.expand(),
            ),
          // Dark overlay
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  ErusoColors.heroStart.withValues(alpha: overlayOpacity),
                  ErusoColors.heroStart.withValues(alpha: overlayOpacity + 0.2),
                ],
              ),
            ),
          ),
          // Content
          SafeArea(child: child),
        ],
      ),
    );
  }
}

// ── Section Header ───────────────────────────────────────────
class ErusoSectionHeader extends StatelessWidget {
  final String title;
  final String? subtitle;
  final Widget? action;

  const ErusoSectionHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.action,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: ErusoTypography.h3.copyWith(color: ErusoColors.ink900)),
              if (subtitle != null) ...[
                const SizedBox(height: 4),
                Text(subtitle!, style: ErusoTypography.caption.copyWith(color: ErusoColors.ink500)),
              ],
            ],
          ),
        ),
        if (action != null) action!,
      ],
    );
  }
}

// ── Loading Shimmer ───────────────────────────────────────────
class ErusoShimmerBox extends StatefulWidget {
  final double width;
  final double height;
  final double borderRadius;

  const ErusoShimmerBox({
    super.key,
    required this.width,
    required this.height,
    this.borderRadius = ErusoRadius.md,
  });

  @override
  State<ErusoShimmerBox> createState() => _ErusoShimmerBoxState();
}

class _ErusoShimmerBoxState extends State<ErusoShimmerBox>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<double> _animation;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    )..repeat(reverse: true);
    _animation = Tween<double>(begin: 0.3, end: 0.7).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeInOut),
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _animation,
      builder: (_, __) => Container(
        width: widget.width,
        height: widget.height,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(widget.borderRadius),
          color: ErusoColors.ink200.withValues(alpha: _animation.value),
        ),
      ),
    );
  }
}
