# Серверга чиқариш (production)

Натижа: `https://сизнинг-домен.uz` — HTTPS, логин/парол, кунлик backup, `git push` билан янгиланиш.

## 0. Нима керак

| Нима | Тавсия | Тахминий нарх |
|------|--------|---------------|
| VPS сервер | Ubuntu 22.04/24.04, 2 vCPU, 2–4 GB RAM, 40 GB диск. Масалан: Hetzner, DigitalOcean, Contabo ёки Ўзбекистондаги провайдер (ahost.uz, uzcloud.uz ва б.) | $5–15 / ой |
| Домен | `.uz` — uz-регистраторлардан (webname.uz, ahost.uz ва б.); `.com` — Namecheap, Cloudflare | `.uz` ≈ 50–100 минг сўм/йил |
| GitHub аккаунт | Хусусий (private) репозиторий | бепул |

> Шахсий маълумотлар қонунчилиги бўйича Ўзбекистон фуқаролари маълумотлари Ўзбекистон ҳудудидаги серверда сақланиши талаб қилиниши мумкин — давлат лойиҳаси бўлса, маҳаллий провайдерни танланг.

## 1. Кодни GitHub'га юклаш (бир марта)

1. github.com да **private** репозиторий яратинг, масалан `nasilchilik`.
2. Компьютерда (лойиҳа папкасида):

```powershell
git remote add origin https://github.com/<логин>/nasilchilik.git
```

```powershell
git push -u origin main
```

## 2. Доменни серверга улаш

Домен сотиб олинган жойнинг DNS бўлимида иккита **A** ёзув қўшинг:

| Тури | Номи | Қиймати |
|------|------|---------|
| A | `@` | сервер IP манзили |
| A | `www` | сервер IP манзили |

DNS тарқалиши 5 дақиқадан бир неча соатгача.

## 3. Серверга ўрнатиш (бир марта)

Серверга SSH орқали киринг (`ssh root@IP`) ва:

```bash
git clone https://github.com/<логин>/nasilchilik.git /opt/nasilchilik
cd /opt/nasilchilik
sudo bash deploy/install.sh nasilchilik.uz
```

Скрипт: Docker'ни ўрнатади, firewall'ни ёқади (22/80/443), махфий калитлар билан `.env` яратади,
иловани ишга туширади ва охирида **админ логин/паролини** кўрсатади. HTTPS сертификат автоматик олинади.

Private репозиторий учун `git clone` да GitHub логин ва **Personal Access Token** (парол ўрнига) сўралади
(GitHub → Settings → Developer settings → Fine-grained tokens, фақат шу репога `Contents: Read`).

## 4. Янгилаш

Компьютерда ўзгартириш → `git commit` → `git push`. Сўнг серверда:

```bash
cd /opt/nasilchilik && bash deploy/update.sh
```

**Автоматик янгилаш** (ихтиёрий): GitHub → репо → Settings → Secrets and variables → Actions да
`SSH_HOST`, `SSH_USER`, `SSH_KEY`, `APP_DIR` (=/opt/nasilchilik) қўшинг —
шундан сўнг ҳар `git push` да сервер ўзи янгиланади (`.github/workflows/deploy.yml`).

## 5. Backup

- Ҳар куни 02:00 да `/opt/nasilchilik/backups/` га автоматик (14 кун сақланади).
- Қўлда: `bash deploy/backup-now.sh`
- Тиклаш: `bash deploy/restore.sh backups/<файл>.sql.gz`
- Тавсия: backups папкасини вақти-вақти билан бошқа жойга (компьютерга) кўчириб туринг:
  `scp root@IP:/opt/nasilchilik/backups/*.sql.gz .`

## 6. Фойдали буйруқлар (серверда)

```bash
docker compose ps              # ҳолат
docker compose logs -f app     # илова логлари
docker compose restart app     # қайта ишга тушириш
```

## 7. «Ариза ташлаш» ва SMS (Eskiz)

Калит киритилмагунча ариза SMS кодсиз қабул қилинади: «Аризалар» бўлимида рақам «текширилмаган» деб туради, администратор қўнғироқ қилиб текширади ва тасдиқлаганда экранда чиққан логин-паролни ўзи айтади. SMS кодни ёқиш учун серверда `/opt/nasilchilik/.env` га ёзинг:

```
ESKIZ_EMAIL=...
ESKIZ_PASSWORD=...
ESKIZ_FROM=4546
```

Сўнг `docker compose up -d`. Иккита матн Eskiz'да олдиндан тасдиқланган бўлиши керак (`backend/src/sms.js` билан сўзма-сўз бир хил):

- `Nasilchilik tizimiga kirish kodi: 123456. Kodni hech kimga bermang.`
- `Nasilchilik tizimiga arizangiz tasdiqlandi. Login: 998901234567 Parol: abc23defg`

Бир кунда энг кўпи билан `SMS_DAILY_LIMIT` (200) та тасдиқлаш коди юборилади.

## 8. Click тўлови (йиллик обуна)

Ариза тасдиқлангач, фойдаланувчи биринчи киришда Click орқали тўлайди ва обунаси бир йилга очилади. Click билан шартнома тузилгач:

1. Click менежерига (ёки merchant кабинетига) шу манзилларни беринг:
   - Prepare URL: `https://ДОМЕН/api/click/prepare`
   - Complete URL: `https://ДОМЕН/api/click/complete`
2. Серверда `/opt/nasilchilik/.env` га ёзинг, сўнг `docker compose up -d`:

```
CLICK_SERVICE_ID=...
CLICK_MERCHANT_ID=...
CLICK_SECRET_KEY=...
CLICK_PRICE=...        # бир йиллик нарх, сўмда
```

- Тўрттаси ҳам тўлдирилмагунча тўлов сўралмайди.
- Аввалдан бор фойдаланувчилардан тўлов сўралмайди; керак бўлса «Фойдаланувчилар» → таҳрирлаш → «тўлов».
- Нақд тўлаган ёки текин фойдаланадиган одамга шу ерда «текин» танланади.
- Тўловлар базада `click_payments` жадвалида. Пулни қайтариш Click кабинетида қилинади, обуна эса ўзи ёпилмайди.

## Хавфсизлик

- Биринчи киришдан сўнг админ паролини алмаштиринг (чап панел → «парол»).
- Ҳар бир ходимга алоҳида фойдаланувчи очинг («Фойдаланувчилар» бўлими): фойдаланувчи / кўрувчи.
- Пароллар администраторга кўринади: базада улар шифрланган, калити `.env` даги `JWT_SECRET`. `.env` ни ҳеч кимга берманг; `JWT_SECRET` алмашса, пароллар эгаси қайта киргунча кўринмайди.
- `.env` файли ҳеч қачон GitHub'га юкланмайди (`.gitignore`да).
- Логин саҳифасида 15 дақиқада 10 та нотўғри уринишдан сўнг блоклаш бор.
