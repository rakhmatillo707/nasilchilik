import 'package:material_ui/material_ui.dart';

class C {
  static const brand = Color(0xFF1F7A4D);
  static const brandSoft = Color(0xFFE8F4EE);
  static const dark = Color(0xFF17352A);
  static const bg = Color(0xFFF4F6F8);
  static const line = Color(0xFFE2E6EB);
  static const text = Color(0xFF1D2630);
  static const muted = Color(0xFF66717E);
  static const red = Color(0xFFC23B32);
  static const redSoft = Color(0xFFFCEDEB);
}

ThemeData appTheme() {
  final scheme = ColorScheme.fromSeed(seedColor: C.brand, primary: C.brand, error: C.red, surface: Colors.white);
  OutlineInputBorder border(Color c, [double w = 1]) => OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: c, width: w));
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(12));
  const strong = TextStyle(fontSize: 15.5, fontWeight: FontWeight.w600);
  return ThemeData(
    colorScheme: scheme,
    scaffoldBackgroundColor: C.bg,
    appBarTheme: const AppBarTheme(
      backgroundColor: C.dark,
      foregroundColor: Colors.white,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: Colors.white),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      hintStyle: const TextStyle(color: Color(0xFF8A96A3)),
      errorMaxLines: 3,
      helperMaxLines: 3,
      border: border(const Color(0xFFCFD6DD)),
      enabledBorder: border(const Color(0xFFCFD6DD)),
      disabledBorder: border(C.line),
      focusedBorder: border(C.brand, 1.6),
      errorBorder: border(C.red),
      focusedErrorBorder: border(C.red, 1.6),
    ),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(minimumSize: const Size(0, 48), shape: shape, textStyle: strong)),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48), shape: shape, textStyle: strong, side: const BorderSide(color: Color(0xFFCFD6DD)), backgroundColor: Colors.white),
    ),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(minimumSize: const Size(0, 44), shape: shape, textStyle: strong)),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
    ),
    dialogTheme: DialogThemeData(backgroundColor: Colors.white, surfaceTintColor: Colors.transparent, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20))),
    floatingActionButtonTheme: const FloatingActionButtonThemeData(backgroundColor: C.brand, foregroundColor: Colors.white),
    snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating, shape: shape),
    dividerTheme: const DividerThemeData(color: C.line, space: 1, thickness: 1),
  );
}

/// (фон, ёзув) ранглари — ҳолат белгилари учун
(Color, Color) statusColors(String s) => switch (s) {
      'актив' || 'ижобий' || 'боқувда' || 'бўғоз' || 'тасдиқ' || 'фаол' || 'уруғлантирилган' => (const Color(0xFFE3F4EA), const Color(0xFF1D6B42)),
      'бекор қилинган' || 'бекор қилинди' || 'салбий' || 'қайта уруғлантириш' || 'рад' || 'муддати ўтган' => (const Color(0xFFFBE7E5), const Color(0xFFA8322A)),
      'жараёнда' || 'уруғлантиришгача' => (const Color(0xFFFDF1DC), const Color(0xFF8A5A12)),
      'етказилди' || 'туғилди' || 'сотилган' || 'сотилди' => (const Color(0xFFE4EEFA), const Color(0xFF24589A)),
      _ => (const Color(0xFFECEFF1), const Color(0xFF59636E)),
    };
