import 'package:flutter_test/flutter_test.dart';
import 'package:nasilchilik/api.dart';
import 'package:nasilchilik/pages/semen.dart';
import 'package:nasilchilik/ui/form.dart';

void main() {
  test('сервер манзили', () {
    expect(normalizeServer(' 192.168.1.5 '), 'http://192.168.1.5:4000');
    expect(normalizeServer('http://10.0.0.2:5173/'), 'http://10.0.0.2:5173');
    expect(normalizeServer('nasilchilik.uz'), 'https://nasilchilik.uz');
    // интернетдаги серверга http ёзилса ҳам https бўлади
    expect(normalizeServer('http://nasilchilik.uz/login'), 'https://nasilchilik.uz');
    expect(normalizeServer('http://8.8.8.8'), 'https://8.8.8.8');
    expect(() => normalizeServer(''), throwsA(isA<ApiError>()));
  });

  test('сон ва сана', () {
    expect(fmtNum(1250000), '1\u00a0250\u00a0000');
    expect(fmtNum('999'), '999');
    expect(fmtNum(-1234.5, 2), '−1\u00a0234,50');
    expect(fmtNum(null), '');
    expect(fmtDate('2026-02-09'), '09.02.2026');
    expect(addDays('2026-02-28', 1), '2026-03-01');
  });

  test('сўров манзили', () {
    expect(path('/a', {'x': null, 'y': ''}), '/a');
    expect(path('/a', {'sex': 'урғочи'}), '/a?sex=%D1%83%D1%80%D2%93%D0%BE%D1%87%D0%B8');
  });

  test('уруғ қолдиғи', () {
    final rows = [
      {'tx_date': '2025-05-01', 'tx_type': 'кирим', 'qty': 10},
      {'tx_date': '2025-06-01', 'tx_type': 'чиқим', 'qty': 3},
      {'tx_date': '2026-01-01', 'tx_type': 'кирим', 'qty': 5},
      {'tx_date': '2026-02-01', 'tx_type': 'чиқим', 'qty': 1},
    ];
    expect(semenBalance(rows, 2025), 7);
    expect(semenBalance(rows, 2026), 11);
    expect(semenLedger(rows, 2026).map((r) => r['balance']), [11, 12]);
  });

  test('паспорт: 2 ҳарф, кейин фақат рақам', () {
    expect(cleanPassport('ab12cd34567'), 'AB1234567');
    expect(cleanPassport('abc'), 'AB');
    expect(cleanPassport('a1'), 'A');
    expect(cleanPassport('12'), '');
    expect(cleanPassport('AB 123456789'), 'AB1234567');
  });

  test('форма текшируви', () {
    final passport = F('p', 'паспорт', pattern: passportRe);
    expect(fieldError(passport, 'AB1234567'), isNull);
    expect(fieldError(passport, 'A123'), isNotNull);
    expect(fieldError(passport, ''), isNull);
    expect(fieldError(const F('x', 'x', required: true), '  '), isNotNull);
    expect(fieldError(const F('n', 'n', type: T.decimal), '1 200,5'), isNull);
  });

  test('янги обуна амалдагиси тугагач бошланади', () {
    expect(nextPeriod([], '2026-12-15'), {'start_date': '2026-12-15', 'end_date': '2027-12-14'});
    expect(nextPeriod([], '2027-12-15')['end_date'], '2028-12-14'); // кабиса йили
    final subs = <Rec>[
      {'start_date': '2027-03-02', 'end_date': '2028-03-01'},
      {'start_date': '2026-03-02', 'end_date': '2027-03-01'},
    ];
    expect(nextPeriod(subs, '2026-12-15')['start_date'], '2028-03-02');
    expect(nextPeriod([{'start_date': '2025-01-01', 'end_date': '2025-12-31'}], '2026-12-15')['start_date'], '2026-12-15');
  });

  test('нофаол зот фақат танланган бўлса кўринади', () {
    final b = <Rec>[{'id': 1, 'status': 'актив'}, {'id': 2, 'status': 'нофаол'}];
    expect(activeBreeds(b).length, 1);
    expect(activeBreeds(b, 2).length, 2);
  });
}
