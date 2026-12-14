# Насилчилик — мобил илова (Flutter)

Сайтдаги 8 та бўлимнинг ҳаммаси: шу API ва шу база билан ишлайди. Android учун APK шу компьютерда,
iPhone учун IPA GitHub'да йиғилади (Mac керак эмас).

## Телефонга ўрнатиш

1. **Android:** `Nasilchilik.apk` файлини телефонга юборинг ва очинг. Телефон «номаълум манба» деб сўраса — рухсат беринг.
   **iPhone:** қуйидаги «iPhone (IPA)» бўлимига қаранг.
2. Компьютерда дастурни ишга туширинг (`start.bat`). Телефон ва компьютер **битта Wi-Fi**'да бўлсин.
3. Иловада «Сервер манзили»га компьютернинг IP манзилини ёзинг, масалан `192.168.1.5`
   (компьютерда `ipconfig` буйруғидаги «IPv4 Address»). Логин ва парол — сайтдаги билан бир хил.

Уланмаса: Windows Firewall сўраганда Node.js'га «Private networks» учун рухсат беринг.

Сайт серверга чиқарилгандан кейин манзилга домен ёзилади (`nasilchilik.uz`) — илова исталган жойдан ишлайди.
Оддий `http` фақат маҳаллий тармоқда ишлатилади, интернетда доим `https`.

## iPhone (IPA)

1. `mobile/` ўзгариши `main`'га push қилинса, IPA ўзи йиғилади (ёки GitHub → Actions → «iPhone илова (IPA)» → Run workflow).
2. Иш тугагач, ўша саҳифа пастидаги **Artifacts → Nasilchilik-iPhone** ни юклаб олинг ва zip ичидан `Nasilchilik.ipa` ни чиқаринг.
3. Файл имзоланмаган, тўғридан-тўғри ўрнатилмайди: iPhone'ни кабель билан компьютерга улаб, Sideloadly орқали ўз Apple ID'ингиз билан ўрнатинг.
   Бепул Apple ID'да илова 7 кун ишлайди, кейин қайта ўрнатилади.

Кўпчиликка тарқатиш (TestFlight / App Store) учун пуллик Apple Developer аккаунти керак.

## Йиғиш (Android)

```powershell
cd mobile
flutter pub get
flutter test
flutter build apk --release --target-platform android-arm,android-arm64
```

Натижа: `build/app/outputs/flutter-apk/app-release.apk`. Сервер манзилини олдиндан ёзиб қўйиш учун
`--dart-define=API_URL=https://nasilchilik.uz` қўшинг.

Google Play'га чиқариш учун ўз имзо калитингиз керак: https://docs.flutter.dev/deployment/android
(ҳозирги APK debug калити билан имзоланган — қўлда ўрнатишга етади).

## Тузилиши

```
lib/api.dart     — сервер билан алоқа, сессия, сана/сон форматлари
lib/ui/          — умумий рўйхат, форма, танлаш ойналари, ранглар
lib/pages/       — ҳар бир бўлим
test/            — автоматик синовлар
```
