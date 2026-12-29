import 'package:material_ui/material_ui.dart';

import '../../domain/models.dart';

// The website's tokens (front_library/src/index.css), for both themes.
@immutable
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.ink, required this.ink800, required this.ink700, required this.ink600, required this.ink500,
    required this.bone, required this.boneMuted, required this.boneDim, required this.veil,
    required this.marquee, required this.marqueeInk, required this.accent, required this.danger,
    required this.watching, required this.toWatch, required this.waiting, required this.completed, required this.dropped,
    required this.scrim, required this.onScrim,
  });

  final Color ink, ink800, ink700, ink600, ink500, bone, boneMuted, boneDim, veil, marquee, marqueeInk, accent, danger;
  final Color watching, toWatch, waiting, completed, dropped, scrim, onScrim;

  static const dark = AppColors(
    ink: Color(0xFF0B0C10), ink800: Color(0xFF14161C), ink700: Color(0xFF1C1F27), ink600: Color(0xFF272B35), ink500: Color(0xFF363B47),
    bone: Color(0xFFECEAE4), boneMuted: Color(0xFFA7A9B0), boneDim: Color(0xFF7E818B), veil: Color(0xFFFFFFFF),
    marquee: Color(0xFFF4B740), marqueeInk: Color(0xFF1A1305), accent: Color(0xFFF4B740), danger: Color(0xFFFB7185),
    watching: Color(0xFFFF6B4A), toWatch: Color(0xFF6E9BFF), waiting: Color(0xFFE879B9), completed: Color(0xFF4CC38A), dropped: Color(0xFF8B8F99),
    scrim: Color(0xFF0B0C10), onScrim: Color(0xFFECEAE4),
  );

  static const light = AppColors(
    ink: Color(0xFFF3F4F7), ink800: Color(0xFFFFFFFF), ink700: Color(0xFFE9EBF0), ink600: Color(0xFFDADDE4), ink500: Color(0xFFC4C8D1),
    bone: Color(0xFF111217), boneMuted: Color(0xFF484B56), boneDim: Color(0xFF606370), veil: Color(0xFF0F1220),
    marquee: Color(0xFFF4B740), marqueeInk: Color(0xFF1A1305), accent: Color(0xFF966200), danger: Color(0xFFBE123C),
    watching: Color(0xFFD64624), toWatch: Color(0xFF2C60D4), waiting: Color(0xFFBA3289), completed: Color(0xFF168752), dropped: Color(0xFF6A6F7A),
    scrim: Color(0xFF0B0C10), onScrim: Color(0xFFECEAE4),
  );

  Color status(TitleStatus s) => switch (s) {
        TitleStatus.watching => watching,
        TitleStatus.toWatch => toWatch,
        TitleStatus.waiting => waiting,
        TitleStatus.completed => completed,
        TitleStatus.dropped => dropped,
      };

  @override
  AppColors copyWith() => this;

  @override
  AppColors lerp(ThemeExtension<AppColors>? other, double t) => t < 0.5 ? this : (other as AppColors? ?? this);
}

extension AppTheme on BuildContext {
  AppColors get colors => Theme.of(this).extension<AppColors>()!;
  TextTheme get text => Theme.of(this).textTheme;
}

// League Gothic for display headings; Hanken Grotesk for everything else.
const _display = 'LeagueGothic';
const _sans = 'HankenGrotesk';

TextStyle display(BuildContext context, double size, {Color? color}) =>
    TextStyle(fontFamily: _display, fontSize: size, height: 1.05, color: color ?? context.colors.bone, letterSpacing: 0.2);

TextStyle _font({double? fontSize, FontWeight? fontWeight, Color? color}) =>
    TextStyle(fontFamily: _sans, fontSize: fontSize, fontWeight: fontWeight, color: color);

ThemeData buildTheme(Brightness brightness) {
  final c = brightness == Brightness.dark ? AppColors.dark : AppColors.light;
  final base = ThemeData(brightness: brightness, useMaterial3: true, fontFamily: _sans);
  final text = base.textTheme.apply(bodyColor: c.bone, displayColor: c.bone, fontFamily: _sans);
  final scheme = ColorScheme.fromSeed(seedColor: c.marquee, brightness: brightness).copyWith(
    primary: c.marquee, onPrimary: c.marqueeInk, surface: c.ink, onSurface: c.bone,
    surfaceContainerLowest: c.ink, surfaceContainerLow: c.ink800, surfaceContainer: c.ink800,
    surfaceContainerHigh: c.ink700, surfaceContainerHighest: c.ink600, outline: c.ink500, outlineVariant: c.ink600,
    error: c.danger, secondary: c.marquee, onSecondary: c.marqueeInk,
  );
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(14));
  return base.copyWith(
    colorScheme: scheme,
    scaffoldBackgroundColor: c.ink,
    textTheme: text,
    extensions: [c],
    splashFactory: InkSparkle.splashFactory,
    appBarTheme: AppBarTheme(
      backgroundColor: c.ink, foregroundColor: c.bone, elevation: 0, scrolledUnderElevation: 0, centerTitle: false,
      titleTextStyle: TextStyle(fontFamily: _display, fontSize: 30, color: c.bone),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: c.ink800, indicatorColor: c.marquee.withValues(alpha: 0.18), height: 66,
      labelTextStyle: WidgetStateProperty.resolveWith((s) => _font(
            fontSize: 12, fontWeight: FontWeight.w600, color: s.contains(WidgetState.selected) ? c.bone : c.boneDim)),
      iconTheme: WidgetStateProperty.resolveWith((s) => IconThemeData(color: s.contains(WidgetState.selected) ? c.accent : c.boneDim)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: c.marquee, foregroundColor: c.marqueeInk, minimumSize: const Size(48, 48), shape: shape,
        textStyle: _font(fontWeight: FontWeight.w700, fontSize: 15),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: c.bone, backgroundColor: c.veil.withValues(alpha: 0.07), side: BorderSide.none, minimumSize: const Size(48, 48), shape: shape,
        textStyle: _font(fontWeight: FontWeight.w700, fontSize: 15),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(foregroundColor: c.bone, minimumSize: const Size(44, 44), shape: shape,
          textStyle: _font(fontWeight: FontWeight.w600, fontSize: 15)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: c.ink800,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: c.ink600)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: c.ink600)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: c.marquee, width: 1.5)),
      errorBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: c.danger)),
      hintStyle: TextStyle(color: c.boneDim),
      labelStyle: TextStyle(color: c.boneMuted),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: c.veil.withValues(alpha: 0.06), selectedColor: c.bone, side: BorderSide.none,
      labelStyle: _font(fontWeight: FontWeight.w600, color: c.boneMuted),
      secondaryLabelStyle: _font(fontWeight: FontWeight.w600, color: c.ink),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)), showCheckmark: false,
    ),
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: c.ink800, showDragHandle: true, dragHandleColor: c.ink500,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24)))),
    dialogTheme: DialogThemeData(backgroundColor: c.ink800, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22))),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating, backgroundColor: c.ink700, actionTextColor: c.marquee,
      contentTextStyle: _font(color: c.bone, fontWeight: FontWeight.w500),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
    dividerTheme: DividerThemeData(color: c.veil.withValues(alpha: 0.06), space: 1),
    tabBarTheme: TabBarThemeData(
      labelColor: c.bone, unselectedLabelColor: c.boneMuted, indicatorColor: c.marquee, dividerColor: c.veil.withValues(alpha: 0.06),
      labelStyle: _font(fontWeight: FontWeight.w600, fontSize: 15),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: c.marquee),
  );
}
