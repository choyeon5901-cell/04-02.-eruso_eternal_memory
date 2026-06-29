// ============================================================
// eruso Design System — Flutter Tokens
// eternal memory · 영원의 기억
// ============================================================

import 'package:flutter/material.dart';

// ── Colors ──────────────────────────────────────────────────
class ErusoColors {
  ErusoColors._();

  // Primary Navy
  static const navy900 = Color(0xFF1F3556);
  static const navy800 = Color(0xFF243F66);
  static const navy700 = Color(0xFF304D73); // ★ Primary brand navy
  static const navy600 = Color(0xFF3D5A80);
  static const navy500 = Color(0xFF4A6B96);
  static const navy300 = Color(0xFF8FA4C1);
  static const navy100 = Color(0xFFDCE5F3);
  static const navy50  = Color(0xFFE8EDF2);

  // Warm Gold (accent / CTA)
  static const gold700 = Color(0xFFA88845);
  static const gold600 = Color(0xFFC7A65B); // ★ Primary CTA gold
  static const gold500 = Color(0xFFC9A961);
  static const gold400 = Color(0xFFD4B97A);
  static const gold200 = Color(0xFFE8D9B0);
  static const gold100 = Color(0xFFF3E9CE);

  // Warm Cream
  static const cream50  = Color(0xFFFAF8F5); // ★ Default app bg
  static const cream100 = Color(0xFFF5F1E8);
  static const cream200 = Color(0xFFF4EFE7);
  static const paper    = Color(0xFFF7F5F2);

  // Cool Fog
  static const fog  = Color(0xFFE8EDF2);
  static const mist = Color(0xFFF1F4F8);

  // Spiritual Accents
  static const lavender500 = Color(0xFFA68EC7); // ★ Memorial message active chip
  static const lavender300 = Color(0xFFC8B8DC);
  static const lavender100 = Color(0xFFEDE6F4);
  static const sage500     = Color(0xFF8BA888);
  static const sage300     = Color(0xFFB5C8B2);
  static const sage100     = Color(0xFFE2EBE0);
  static const rose500     = Color(0xFFC9A0A0);
  static const rose100     = Color(0xFFF2E4E4);

  // Brand Cyan (이루소 로고 시그니처 — 영혼의 빛)
  static const cyan500 = Color(0xFF20BFEE);
  static const cyan400 = Color(0xFF5FCFF2);
  static const cyan100 = Color(0xFFD9F1FA);

  // Ink (text)
  static const ink900 = Color(0xFF1F2937); // Primary text
  static const ink800 = Color(0xFF2B2B2B);
  static const ink700 = Color(0xFF3A3A3A); // Body strong
  static const ink600 = Color(0xFF4B5563); // Secondary text
  static const ink500 = Color(0xFF6B7280); // Tertiary
  static const ink400 = Color(0xFF9CA3AF); // Disabled
  static const ink300 = Color(0xFFD1D5DB); // Border
  static const ink200 = Color(0xFFE5E7EB);
  static const ink100 = Color(0xFFF3F4F6);

  // Semantic
  static const success = Color(0xFF6B9B7A);
  static const warning = Color(0xFFD4A24C);
  static const danger  = Color(0xFFC25450);
  static const info    = Color(0xFF4A6B96);

  // Glass
  static const glassWhite  = Color(0xC7FFFFFF); // rgba(255,255,255,0.78)
  static const glassStrong = Color(0xE0FFFFFF); // rgba(255,255,255,0.88)
  static const glassBorder = Color(0x99FFFFFF); // rgba(255,255,255,0.60)
  static const glassNavy   = Color(0xA61F3556); // rgba(31,53,86,0.65)

  // Hero gradient colors
  static const heroStart = Color(0xFF1F3556);
  static const heroMid   = Color(0xFF2C4A6B);
  static const heroEnd   = Color(0xFF3D5A80);
}

// ── Gradients ───────────────────────────────────────────────
class ErusoGradients {
  ErusoGradients._();

  static const hero = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF1F3556), Color(0xFF2C4A6B), Color(0xFF3D5A80)],
    stops: [0.0, 0.6, 1.0],
  );

  static const heroWarm = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF243F66), Color(0xFF4A6B96), Color(0xFFC7A65B)],
    stops: [0.0, 0.5, 1.0],
  );

  static const dividerGold = LinearGradient(
    begin: Alignment.centerLeft,
    end: Alignment.centerRight,
    colors: [Colors.transparent, Color(0xFFC7A65B), Colors.transparent],
    stops: [0.0, 0.5, 1.0],
  );

  static const goldButton = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFFB8903A), Color(0xFFDDC070)],
  );
}

// ── Shadows ─────────────────────────────────────────────────
class ErusoShadows {
  ErusoShadows._();

  static const xs = [
    BoxShadow(color: Color(0x0A1F3556), blurRadius: 2, offset: Offset(0, 1)),
  ];

  static const sm = [
    BoxShadow(color: Color(0x0F1F3556), blurRadius: 8, offset: Offset(0, 2)),
  ];

  static const md = [
    BoxShadow(color: Color(0x141F3556), blurRadius: 18, offset: Offset(0, 6)),
    BoxShadow(color: Color(0x0A1F3556), blurRadius: 2, offset: Offset(0, 1)),
  ];

  static const lg = [
    BoxShadow(color: Color(0x1A1F3556), blurRadius: 32, offset: Offset(0, 12)),
    BoxShadow(color: Color(0x0D1F3556), blurRadius: 6, offset: Offset(0, 2)),
  ];

  static const xl = [
    BoxShadow(color: Color(0x241F3556), blurRadius: 56, offset: Offset(0, 24)),
    BoxShadow(color: Color(0x0F1F3556), blurRadius: 12, offset: Offset(0, 4)),
  ];

  static const glass = [
    BoxShadow(color: Color(0x1A1F3556), blurRadius: 24, offset: Offset(0, 8)),
  ];

  static const gold = [
    BoxShadow(color: Color(0x47C7A65B), blurRadius: 16, offset: Offset(0, 4)),
  ];
}

// ── Spacing ─────────────────────────────────────────────────
class ErusoSpacing {
  ErusoSpacing._();

  static const s1  = 4.0;
  static const s2  = 8.0;
  static const s3  = 12.0;
  static const s4  = 16.0;
  static const s5  = 20.0;
  static const s6  = 24.0;
  static const s8  = 32.0;
  static const s10 = 40.0;
  static const s12 = 48.0;
  static const s16 = 64.0;
  static const s20 = 80.0;
  static const s24 = 96.0;
}

// ── Border Radius ───────────────────────────────────────────
class ErusoRadius {
  ErusoRadius._();

  static const xs   = 4.0;
  static const sm   = 8.0;
  static const md   = 12.0;
  static const lg   = 16.0;  // ★ Card default
  static const xl   = 24.0;
  static const r2xl = 32.0;
  static const full = 999.0;

  static final borderXs   = BorderRadius.circular(xs);
  static final borderSm   = BorderRadius.circular(sm);
  static final borderMd   = BorderRadius.circular(md);
  static final borderLg   = BorderRadius.circular(lg);
  static final borderXl   = BorderRadius.circular(xl);
  static final border2xl  = BorderRadius.circular(r2xl);
  static final borderFull = BorderRadius.circular(full);
}

// ── Typography ──────────────────────────────────────────────
class ErusoTypography {
  ErusoTypography._();

  static const _font = 'Pretendard';

  static const display1 = TextStyle(
    fontFamily: _font, fontSize: 56, fontWeight: FontWeight.w700,
    height: 1.15, letterSpacing: -0.022 * 56,
  );

  static const display2 = TextStyle(
    fontFamily: _font, fontSize: 44, fontWeight: FontWeight.w700,
    height: 1.2, letterSpacing: -0.02 * 44,
  );

  static const h1 = TextStyle(
    fontFamily: _font, fontSize: 36, fontWeight: FontWeight.w700,
    height: 1.25, letterSpacing: -0.018 * 36,
  );

  static const h2 = TextStyle(
    fontFamily: _font, fontSize: 28, fontWeight: FontWeight.w600,
    height: 1.3, letterSpacing: -0.014 * 28,
  );

  static const h3 = TextStyle(
    fontFamily: _font, fontSize: 22, fontWeight: FontWeight.w600,
    height: 1.35, letterSpacing: -0.012 * 22,
  );

  static const h4 = TextStyle(
    fontFamily: _font, fontSize: 18, fontWeight: FontWeight.w600,
    height: 1.4, letterSpacing: -0.01 * 18,
  );

  static const bodyLg = TextStyle(
    fontFamily: _font, fontSize: 17, fontWeight: FontWeight.w400,
    height: 1.65, letterSpacing: -0.011 * 17,
  );

  static const body = TextStyle(
    fontFamily: _font, fontSize: 15, fontWeight: FontWeight.w400,
    height: 1.65, letterSpacing: -0.011 * 15,
  );

  static const bodySm = TextStyle(
    fontFamily: _font, fontSize: 14, fontWeight: FontWeight.w400,
    height: 1.6,
  );

  static const caption = TextStyle(
    fontFamily: _font, fontSize: 12, fontWeight: FontWeight.w400,
    height: 1.5,
  );

  static const label = TextStyle(
    fontFamily: _font, fontSize: 13, fontWeight: FontWeight.w500,
    height: 1.4,
  );

  static const button = TextStyle(
    fontFamily: _font, fontSize: 15, fontWeight: FontWeight.w500,
    height: 1.0, letterSpacing: -0.008 * 15,
  );

  static const overline = TextStyle(
    fontFamily: _font, fontSize: 11, fontWeight: FontWeight.w500,
    height: 1.2, letterSpacing: 0.14 * 11,
  );
}

// ── Theme ────────────────────────────────────────────────────
class ErusoTheme {
  ErusoTheme._();

  static ThemeData get light {
    return ThemeData(
      useMaterial3: true,
      fontFamily: 'Pretendard',
      scaffoldBackgroundColor: ErusoColors.cream50,
      colorScheme: const ColorScheme.light(
        primary: ErusoColors.navy700,
        secondary: ErusoColors.gold600,
        surface: ErusoColors.cream50,
        error: ErusoColors.danger,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.transparent,
        foregroundColor: ErusoColors.ink900,
        elevation: 0,
        titleTextStyle: TextStyle(
          fontFamily: 'Pretendard',
          fontSize: 18,
          fontWeight: FontWeight.w600,
          color: ErusoColors.ink900,
          letterSpacing: -0.011,
        ),
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ErusoRadius.lg),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: ErusoColors.gold600,
          foregroundColor: Colors.white,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ErusoRadius.sm),
          ),
          textStyle: ErusoTypography.button,
          minimumSize: const Size(0, 48),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: ErusoColors.navy700,
          side: const BorderSide(color: ErusoColors.navy100),
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ErusoRadius.sm),
          ),
          textStyle: ErusoTypography.button,
          minimumSize: const Size(0, 48),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(ErusoRadius.sm),
          borderSide: const BorderSide(color: ErusoColors.ink200),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(ErusoRadius.sm),
          borderSide: const BorderSide(color: ErusoColors.ink200),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(ErusoRadius.sm),
          borderSide: const BorderSide(color: ErusoColors.navy700, width: 2),
        ),
        labelStyle: const TextStyle(
          fontFamily: 'Pretendard',
          fontSize: 13,
          fontWeight: FontWeight.w500,
          color: ErusoColors.ink600,
        ),
        hintStyle: const TextStyle(
          fontFamily: 'Pretendard',
          fontSize: 15,
          color: ErusoColors.ink400,
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      ),
      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: Colors.white,
        selectedItemColor: ErusoColors.navy700,
        unselectedItemColor: ErusoColors.ink400,
        type: BottomNavigationBarType.fixed,
        elevation: 8,
        selectedLabelStyle: TextStyle(
          fontFamily: 'Pretendard', fontSize: 11, fontWeight: FontWeight.w600,
        ),
        unselectedLabelStyle: TextStyle(
          fontFamily: 'Pretendard', fontSize: 11, fontWeight: FontWeight.w400,
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: ErusoColors.ink200,
        thickness: 1,
      ),
      textTheme: const TextTheme(
        displayLarge:  ErusoTypography.display1,
        displayMedium: ErusoTypography.display2,
        headlineLarge: ErusoTypography.h1,
        headlineMedium: ErusoTypography.h2,
        headlineSmall: ErusoTypography.h3,
        titleLarge:    ErusoTypography.h4,
        bodyLarge:     ErusoTypography.bodyLg,
        bodyMedium:    ErusoTypography.body,
        bodySmall:     ErusoTypography.bodySm,
        labelLarge:    ErusoTypography.button,
        labelMedium:   ErusoTypography.label,
        labelSmall:    ErusoTypography.caption,
      ),
    );
  }
}
