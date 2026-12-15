import 'package:material_ui/material_ui.dart';

/* Кириш саҳифасида тизим ҳақида — сайтдаги билан бир хил (frontend/src/pages/LoginIntro.jsx).
   Кунлар — қорамолнинг биологик даври (backend/src/geo.js, PERIODS) */
const _gold = Color(0xFFFFD27A), _pale = Color(0xFFC9DAFC), _soft = Color(0xFF9DB0D0);
const _stages = [('0', 'Уруғлантириш'), ('18–21', 'Текширув'), ('30', 'УЗИ'), ('90', 'Ректал текширув'), ('278–285', 'Туғиш')];
const _parts = [
  (Icons.groups_outlined, 'Чорвадор ва чорваси', 'Вилоят, туман ва маҳалла бўйича рўйхат, ҳар бир чорванинг зоти ва насли'),
  (Icons.science_outlined, 'Осеменатор ва уруғ ҳисоби', 'Уруғ кирими, чиқими ва қолдиғи, буюртмалар'),
  (Icons.storefront_outlined, 'Чорва бозори', 'Сотувдаги чорва: тури, зоти ва ҳудуди бўйича қидирув'),
];

class Logo extends StatelessWidget {
  final double size;
  const Logo({super.key, this.size = 46});
  @override
  Widget build(BuildContext context) => Image.asset('assets/logo.png', width: size, height: size, excludeFromSemantics: true);
}

/// Номи ва сарлавҳа; wide — планшетда изоҳи билан
class IntroHead extends StatelessWidget {
  final bool wide;
  const IntroHead({super.key, this.wide = false});
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Row(children: [
          Logo(size: 42),
          SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Насилчилик', style: TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700)),
              Text('ахборот тизими', style: TextStyle(color: _soft, fontSize: 13)),
            ]),
          ),
        ]),
        SizedBox(height: wide ? 26 : 20),
        Text('Уруғлантиришдан туғишгача, ҳар бир сана назоратда', style: TextStyle(color: Colors.white, fontSize: wide ? 34 : 25, height: 1.18, letterSpacing: -.3, fontWeight: FontWeight.w700)),
        if (wide) ...[
          const SizedBox(height: 14),
          const Text('Уруғлантирилган кунни киритасиз. Текширув, УЗИ ва туғиш муддатини тизим ўзи ҳисоблайди ва бугун қайси чорвага қараш кераклигини кўрсатади.', style: TextStyle(color: Color(0xFFDBE5F7), fontSize: 16, height: 1.55)),
        ],
      ]);
}

/// Сигирнинг йўли ва асосий бўлимлар; compact — паст экранда бўлимлар изоҳсиз
class IntroInfo extends StatelessWidget {
  final bool compact;
  const IntroInfo({super.key, this.compact = false});
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Сигирнинг йўли, кунларда', style: TextStyle(color: _soft, fontSize: 13.5, fontWeight: FontWeight.w600)),
        const SizedBox(height: 14),
        for (final (i, s) in _stages.indexed) _Stage(s.$1, s.$2, last: i == _stages.length - 1),
        SizedBox(height: compact ? 18 : 26),
        for (final (icon, name, text) in _parts)
          Padding(
            padding: EdgeInsets.only(bottom: compact ? 10 : 16),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(icon, color: const Color(0xFF9DBCFF), size: 24),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(name, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w600)),
                  if (!compact) Padding(padding: const EdgeInsets.only(top: 2), child: Text(text, style: const TextStyle(color: Color(0xFFB4C4E0), fontSize: 14, height: 1.4))),
                ]),
              ),
            ]),
          ),
      ]);
}

class _Stage extends StatelessWidget {
  final String day, name;
  final bool last;
  const _Stage(this.day, this.name, {required this.last});
  @override
  Widget build(BuildContext context) => IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SizedBox(
            width: 10,
            child: Column(children: [
              const SizedBox(height: 6),
              Container(width: 10, height: 10, decoration: BoxDecoration(shape: BoxShape.circle, color: last ? _gold : _pale)),
              if (!last) Expanded(child: Container(width: 2, margin: const EdgeInsets.only(top: 4), color: const Color(0xFF3F66B5))),
            ]),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: last ? 0 : 14),
              child: Text.rich(
                TextSpan(children: [
                  WidgetSpan(
                    alignment: PlaceholderAlignment.baseline,
                    baseline: TextBaseline.alphabetic,
                    child: ConstrainedBox(constraints: const BoxConstraints(minWidth: 84), child: Text(day, style: TextStyle(color: last ? _gold : Colors.white, fontSize: 16, fontWeight: FontWeight.w700))),
                  ),
                  TextSpan(text: name, style: const TextStyle(color: Color(0xFFDBE5F7), fontSize: 14.5)),
                ]),
              ),
            ),
          ),
        ]),
      );
}

/// Тонг отаётган яйлов: адирлар ортидан логотипдаги сигир қараб турибди
class Pasture extends StatelessWidget {
  const Pasture({super.key});
  @override
  Widget build(BuildContext context) => const AspectRatio(aspectRatio: 800 / 210, child: ExcludeSemantics(child: CustomPaint(painter: _PasturePainter())));
}

class _PasturePainter extends CustomPainter {
  const _PasturePainter();

  /// Бошланиши (x, y), кейин ҳар 6 та сон — битта эгри чизиқ
  static Path _curve(List<double> p) {
    final path = Path()..moveTo(p[0], p[1]);
    for (var i = 2; i < p.length; i += 6) {
      path.cubicTo(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]);
    }
    return path;
  }

  @override
  void paint(Canvas canvas, Size size) {
    Paint fill(Color c) => Paint()
      ..color = c
      ..isAntiAlias = true;
    // пастки четида фон билан орасида чизиқ қолмаслиги учун 1 пиксел ошиқ
    void hill(Color c, List<double> p) => canvas.drawPath(
        _curve(p)
          ..lineTo(800, 264)
          ..lineTo(0, 264)
          ..close(),
        fill(c));

    canvas.save();
    canvas.clipRect(Offset.zero & size);
    canvas.scale(size.width / 800);
    canvas.translate(0, -50); // расм баландлиги 260, тепасидаги 50 бўш
    canvas.drawCircle(const Offset(250, 176), 62, fill(_gold));
    hill(const Color(0xFF234A96), const [0, 150, 120, 96, 220, 118, 330, 150, 440, 182, 560, 196, 800, 112]);

    canvas.save();
    canvas.translate(532, 54);
    canvas.scale(3);
    for (final p in const [
      [22.0, 22.0, 14.0, 21.0, 11.0, 15.0, 13.0, 8.0, 16.0, 13.0, 20.0, 15.0, 27.0, 16.0],
      [42.0, 22.0, 50.0, 21.0, 53.0, 15.0, 51.0, 8.0, 48.0, 13.0, 44.0, 15.0, 37.0, 16.0],
    ]) {
      canvas.drawPath(_curve(p)..close(), fill(_gold)); // шохлари
    }
    for (final p in const [
      [20.0, 24.0, 13.0, 21.0, 7.0, 23.0, 5.0, 29.0, 10.0, 33.0, 16.0, 33.0, 21.0, 30.0],
      [44.0, 24.0, 51.0, 21.0, 57.0, 23.0, 59.0, 29.0, 54.0, 33.0, 48.0, 33.0, 43.0, 30.0],
    ]) {
      canvas.drawPath(_curve(p)..close(), fill(_pale)); // қулоқлари
    }
    canvas.drawPath(
        _curve(const [32, 15, 40, 15, 45, 19, 45, 27, 45, 33, 44, 37, 42, 41])
          ..lineTo(22, 41)
          ..cubicTo(20, 37, 19, 33, 19, 27)
          ..cubicTo(19, 19, 24, 15, 32, 15)
          ..close(),
        fill(Colors.white));
    canvas.drawPath(_curve(const [32, 15, 30, 19, 30, 24, 32, 29, 34, 24, 34, 19, 32, 15]), fill(_pale));
    canvas.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(17, 38, 30, 18), const Radius.circular(9)), fill(_pale));
    final navy = fill(const Color(0xFF173A86));
    for (final x in const [25.5, 38.5]) {
      canvas.drawCircle(Offset(x, 29.5), 2.4, navy);
    }
    for (final x in const [26.5, 37.5]) {
      canvas.drawOval(Rect.fromCenter(center: Offset(x, 46.5), width: 4.4, height: 5.6), navy);
    }
    canvas.restore();

    hill(const Color(0xFF1C3D7D), const [0, 206, 160, 150, 330, 176, 470, 206, 610, 236, 700, 214, 800, 184]);
    hill(const Color(0xFF17336A), const [0, 236, 200, 196, 420, 214, 560, 234, 700, 254, 740, 240, 800, 228]);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_PasturePainter old) => false;
}
