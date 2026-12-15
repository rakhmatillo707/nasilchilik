import 'package:material_ui/material_ui.dart';

/* Кириш саҳифасида тизим ҳақида — сайтдаги билан бир хил (frontend/src/pages/LoginIntro.jsx).
   Кунлар — қорамолнинг биологик даври (backend/src/geo.js, PERIODS) */
const _gold = Color(0xFFFFD27A), _pale = Color(0xFFC9DAFC), _soft = Color(0xFF9DB0D0), _text = Color(0xFFDBE5F7);
const _stages = [('0', 'Уруғлантириш'), ('18–21', 'Текширув'), ('30', 'УЗИ'), ('90', 'Ректал текширув'), ('278–285', 'Туғиш')];
const _parts = [
  (Icons.groups_outlined, 'Чорвадор ва чорваси', 'Вилоят, туман ва маҳалла бўйича рўйхат, ҳар бир чорванинг зоти ва насли'),
  (Icons.monitor_heart_outlined, 'Жорий ҳолат', 'Ҳар бир сигир ҳозир қайси босқичда ва кейинги муддати қачон'),
  (Icons.badge_outlined, 'Осеменаторлар', 'Хизмат ҳудуди ва бажарган ишлари'),
];
const _ledger = [('', 'Йил бошига', '40'), ('+', 'Кирим', '120'), ('−', 'Чиқим', '95'), ('=', 'Қолдиқ', '65')];
const _filters = ['Тури', 'Зоти', 'Вилояти', 'Тумани', 'Ҳолати'];

/// Бўлимлар; sky — осмон ранги, sun — қуёш қанча силжийди (сайтдаги login.css, [data-tab])
enum Section {
  about('Тизим ҳақида', 'Уруғлантиришдан туғишгача, ҳар бир сана назоратда', 'Уруғлантирилган кунни киритасиз. Қолган муддатларни тизим ўзи ҳисоблайди ва бугун қайси чорвага қараш кераклигини кўрсатади.', Color(0xFF14233F), Offset.zero),
  stages('Уруғлантириш', 'Сигирнинг йўли: 5 босқич, 285 кунгача', 'Ҳар бир босқич уруғлантирилган кундан саналади. Қорамол учун кунлар қуйидагича:', Color(0xFF1B3A74), Offset(50, -44)),
  semen('Уруғ ҳисоби', 'Қолдиқ доим маълум', 'Уруғлантириш ёзилганда осеменаторнинг ҳисобидан 1 дона уруғ ўзи чиқим бўлади. Буюртмалар ҳам шу ерда юритилади.', Color(0xFF24509C), Offset(110, -56)),
  market('Чорва бозори', 'Сотувдаги чорва бир жойда', 'Эълонда чорванинг расми, баҳоси ва эгасининг телефони туради. Керагини қуйидагилар бўйича топасиз:', Color(0xFF33274F), Offset(100, -16));

  final String label, title, text;
  final Color sky;
  final Offset sun;
  const Section(this.label, this.title, this.text, this.sky, this.sun);
}

class Logo extends StatelessWidget {
  final double size;
  const Logo({super.key, this.size = 46});
  @override
  Widget build(BuildContext context) => Image.asset('assets/logo.png', width: size, height: size, excludeFromSemantics: true);
}

/// Логотип ва номи
class IntroBrand extends StatelessWidget {
  const IntroBrand({super.key});
  @override
  Widget build(BuildContext context) => const Row(children: [
        Logo(size: 42),
        SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text('Насилчилик', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700)),
            Text('ахборот тизими', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: _soft, fontSize: 13)),
          ]),
        ),
      ]);
}

/// Бўлимлар менюси: телефонда 2 × 2, планшетда бир қатор. selected: null — форма очиқ, ҳеч бири танланмаган
class IntroTabs extends StatelessWidget {
  final Section? selected;
  final ValueChanged<Section> onChanged;
  final bool wide;
  const IntroTabs({super.key, required this.selected, required this.onChanged, this.wide = false});

  Widget _tab(Section s) {
    final on = s == selected;
    return Semantics(
      selected: on,
      button: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: () => onChanged(s),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10),
            child: Center(
              widthFactor: 1,
              heightFactor: 1,
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Container(
                  padding: const EdgeInsets.only(top: 7, bottom: 4),
                  decoration: BoxDecoration(border: Border(bottom: BorderSide(color: on ? _gold : Colors.transparent, width: 3))),
                  child: Text(s.label, style: TextStyle(color: on ? Colors.white : const Color(0xFFC6D3EA), fontSize: 15, fontWeight: FontWeight.w600)),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = [for (final s in Section.values) _tab(s)];
    return Material(
      type: MaterialType.transparency,
      child: wide
          ? Row(mainAxisSize: MainAxisSize.min, children: t)
          : Column(mainAxisSize: MainAxisSize.min, children: [
              Row(children: [Expanded(child: t[0]), Expanded(child: t[1])]),
              Row(children: [Expanded(child: t[2]), Expanded(child: t[3])]),
            ]),
    );
  }
}

/// Танланган бўлим маълумоти
class IntroInfo extends StatelessWidget {
  final Section section;
  final bool wide;
  const IntroInfo(this.section, {super.key, this.wide = false});

  Widget _body() => switch (section) {
        Section.about => Column(children: [
            for (final (icon, name, text) in _parts)
              Padding(
                padding: const EdgeInsets.only(bottom: 16),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Icon(icon, color: _gold, size: 24),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(name, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w600)),
                      const SizedBox(height: 2),
                      Text(text, style: const TextStyle(color: Color(0xFFC3D0E8), fontSize: 14, height: 1.4)),
                    ]),
                  ),
                ]),
              ),
          ]),
        Section.stages => Column(children: [for (final (i, s) in _stages.indexed) _Stage(s.$1, s.$2, last: i == _stages.length - 1)]),
        Section.semen => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Мисол, дона', style: TextStyle(color: Color(0xFFC6D3EA), fontSize: 13)),
            const SizedBox(height: 10),
            Wrap(spacing: 30, runSpacing: 14, children: [
              for (final (sign, name, n) in _ledger)
                ConstrainedBox(
                  constraints: const BoxConstraints(minWidth: 112),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(name, style: const TextStyle(color: _text, fontSize: 14)),
                    Text.rich(
                      TextSpan(children: [
                        if (sign.isNotEmpty) TextSpan(text: '$sign ', style: const TextStyle(color: Color(0xFFB5C9F0), fontWeight: FontWeight.w400)),
                        TextSpan(text: n),
                      ]),
                      style: TextStyle(color: sign == '=' ? _gold : Colors.white, fontSize: 32, height: 1.2, fontWeight: FontWeight.w700),
                    ),
                  ]),
                ),
            ]),
          ]),
        Section.market => Wrap(spacing: 10, runSpacing: 10, children: [
            for (final f in _filters)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
                decoration: BoxDecoration(border: Border.all(color: const Color(0x4DFFFFFF)), borderRadius: BorderRadius.circular(8)),
                child: Text(f, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w600)),
              ),
          ]),
      };

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(section.title, style: TextStyle(color: Colors.white, fontSize: wide ? 34 : 25, height: 1.18, letterSpacing: -.3, fontWeight: FontWeight.w700)),
        const SizedBox(height: 12),
        Text(section.text, style: const TextStyle(color: _text, fontSize: 16, height: 1.55)),
        const SizedBox(height: 24),
        _body(),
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

/// Яйлов: адирлар ва қуёш. Қуёш бўлимга қараб силжийди
class Pasture extends StatelessWidget {
  final Offset sun;
  const Pasture({super.key, this.sun = Offset.zero});
  @override
  Widget build(BuildContext context) => AspectRatio(
        aspectRatio: 800 / 210,
        child: ExcludeSemantics(
          child: TweenAnimationBuilder(
            tween: Tween<Offset>(end: sun),
            duration: const Duration(milliseconds: 700),
            curve: Curves.easeOutCubic,
            builder: (_, v, _) => CustomPaint(painter: _PasturePainter(v)),
          ),
        ),
      );
}

class _PasturePainter extends CustomPainter {
  final Offset sun;
  const _PasturePainter(this.sun);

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
    canvas.drawCircle(const Offset(170, 176) + sun, 62, fill(_gold));
    hill(const Color(0xFF234A96), const [0, 150, 120, 96, 220, 118, 330, 150, 440, 182, 560, 196, 800, 112]);

    hill(const Color(0xFF1C3D7D), const [0, 206, 160, 150, 330, 176, 470, 206, 610, 236, 700, 214, 800, 184]);
    hill(const Color(0xFF17336A), const [0, 236, 200, 196, 420, 214, 560, 234, 700, 254, 740, 240, 800, 228]);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_PasturePainter old) => old.sun != sun;
}
