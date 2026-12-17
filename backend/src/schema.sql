-- Насилчилик тизими: PostgreSQL схемаси (идемпотент)

CREATE TABLE IF NOT EXISTS regions (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS districts (
  id SERIAL PRIMARY KEY,
  region_id INT NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  UNIQUE (region_id, name)
);

ALTER TABLE districts ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 999;

-- 0. Маълумотлар: зот
CREATE TABLE IF NOT EXISTS breeds (
  id SERIAL PRIMARY KEY,
  species TEXT NOT NULL,
  name_cyr TEXT NOT NULL,
  name_lat TEXT,
  name_ru TEXT,
  status TEXT NOT NULL DEFAULT 'актив',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 0. Маълумотлар: биологик давр
CREATE TABLE IF NOT EXISTS bio_periods (
  id SERIAL PRIMARY KEY,
  species TEXT NOT NULL UNIQUE,
  first_insem_min INT NOT NULL DEFAULT 40,
  first_insem_max INT NOT NULL DEFAULT 60,
  check1_min INT NOT NULL DEFAULT 18,
  check1_max INT NOT NULL DEFAULT 21,
  uzd_days INT NOT NULL DEFAULT 30,
  rectal_days INT NOT NULL DEFAULT 90,
  birth_min INT NOT NULL DEFAULT 278,
  birth_max INT NOT NULL DEFAULT 285,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1. Осеменатор
CREATE TABLE IF NOT EXISTS inseminators (
  id SERIAL PRIMARY KEY,
  passport TEXT,
  birth_date DATE,
  full_name TEXT NOT NULL,
  pinfl TEXT,
  education TEXT,
  phone TEXT,
  region_id INT REFERENCES regions(id),
  district_id INT REFERENCES districts(id),
  address TEXT,
  location TEXT,
  certificate TEXT,
  photo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS inseminator_areas (
  id SERIAL PRIMARY KEY,
  inseminator_id INT NOT NULL REFERENCES inseminators(id) ON DELETE CASCADE,
  region_id INT REFERENCES regions(id),
  district_id INT REFERENCES districts(id)
);

CREATE TABLE IF NOT EXISTS inseminator_services (
  id SERIAL PRIMARY KEY,
  inseminator_id INT NOT NULL REFERENCES inseminators(id) ON DELETE CASCADE,
  species TEXT NOT NULL,
  breed_id INT REFERENCES breeds(id),
  price NUMERIC(14,2) NOT NULL DEFAULT 0,
  info TEXT,
  photo TEXT,
  status TEXT NOT NULL DEFAULT 'актив',
  service_date DATE NOT NULL DEFAULT current_date,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Чорвадорлар
CREATE TABLE IF NOT EXISTS farmers (
  id SERIAL PRIMARY KEY,
  passport TEXT,
  birth_date DATE,
  full_name TEXT NOT NULL,
  pinfl TEXT,
  region_id INT REFERENCES regions(id),
  district_id INT REFERENCES districts(id),
  mahalla TEXT,
  address TEXT,
  phone TEXT,
  location TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS animals (
  id SERIAL PRIMARY KEY,
  farmer_id INT NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
  species TEXT NOT NULL,
  breed_id INT REFERENCES breeds(id),
  nickname TEXT,
  sex TEXT NOT NULL DEFAULT 'урғочи',
  tag_number TEXT,
  birth_year INT,
  color TEXT,
  notes TEXT,
  photo TEXT,
  status TEXT NOT NULL DEFAULT 'боқувда',
  last_calving_date DATE,
  mother JSONB NOT NULL DEFAULT '{}'::jsonb,
  father JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS calves (
  id SERIAL PRIMARY KEY,
  mother_id INT NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  birth_date DATE,
  birth_year INT,
  sex TEXT,
  father_breed_id INT REFERENCES breeds(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Уруғлантириш
CREATE TABLE IF NOT EXISTS inseminations (
  id SERIAL PRIMARY KEY,
  animal_id INT NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  inseminator_id INT REFERENCES inseminators(id) ON DELETE SET NULL,
  insem_date DATE NOT NULL,
  semen_batch TEXT,
  semen_breed_id INT REFERENCES breeds(id),
  semen_info TEXT,
  note TEXT,
  photo TEXT,
  price NUMERIC(14,2) NOT NULL DEFAULT 0,
  check1_date DATE,
  check1_result TEXT,          -- 'бўғоз' | 'қайта уруғлантириш'
  uzd_date DATE,
  uzd_result TEXT,             -- 'тасдиқ' | 'рад'
  rectal_date DATE,
  rectal_result TEXT,          -- 'тасдиқ' | 'рад'
  birth_date DATE,
  birth_result TEXT,           -- 'ғуножин' | 'буқача' | ...
  calves_count INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Уруғ ҳисоби
CREATE TABLE IF NOT EXISTS semen_batches (
  id SERIAL PRIMARY KEY,
  inseminator_id INT NOT NULL REFERENCES inseminators(id) ON DELETE CASCADE,
  batch_date DATE NOT NULL,
  qty INT NOT NULL,
  price NUMERIC(14,2) NOT NULL DEFAULT 0,
  supplier TEXT,
  species TEXT,
  breed_id INT REFERENCES breeds(id),
  bull_nickname TEXT,
  bull_number TEXT,
  bull_birth_year INT,
  country TEXT,
  pedigree JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS semen_transactions (
  id SERIAL PRIMARY KEY,
  inseminator_id INT NOT NULL REFERENCES inseminators(id) ON DELETE CASCADE,
  tx_date DATE NOT NULL,
  tx_type TEXT NOT NULL,       -- 'кирим' | 'чиқим'
  description TEXT,
  qty INT NOT NULL,
  price NUMERIC(14,2) NOT NULL DEFAULT 0,
  batch_id INT REFERENCES semen_batches(id) ON DELETE CASCADE,
  insemination_id INT REFERENCES inseminations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS semen_orders (
  id SERIAL PRIMARY KEY,
  inseminator_id INT NOT NULL REFERENCES inseminators(id) ON DELETE CASCADE,
  order_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'актив',   -- 'актив' | 'етказилди' | 'бекор қилинди'
  delivered_date DATE,
  delivered_qty INT,
  delivered_sum NUMERIC(14,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS semen_order_items (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL REFERENCES semen_orders(id) ON DELETE CASCADE,
  species TEXT,
  breed_id INT REFERENCES breeds(id),
  qty INT NOT NULL DEFAULT 0,
  price NUMERIC(14,2) NOT NULL DEFAULT 0
);

-- 6. Маркетплейс
CREATE TABLE IF NOT EXISTS market_listings (
  id SERIAL PRIMARY KEY,
  farmer_id INT REFERENCES farmers(id) ON DELETE SET NULL,
  species TEXT NOT NULL,
  breed_id INT REFERENCES breeds(id),
  region_id INT REFERENCES regions(id),
  district_id INT REFERENCES districts(id),
  full_name TEXT,
  phone TEXT,
  price NUMERIC(14,2),
  info TEXT,
  photo TEXT,
  status TEXT NOT NULL DEFAULT 'актив',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Биллинг
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  farmer_id INT NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
  pay_date DATE NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id SERIAL PRIMARY KEY,
  farmer_id INT NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
  payment_id INT REFERENCES payments(id) ON DELETE CASCADE,
  sub_date DATE NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Фойдаланувчилар
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT,
  position TEXT,
  role TEXT NOT NULL DEFAULT 'operator',   -- roles.code
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS photo TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_enc TEXT; -- администраторга кўрсатиш учун шифрланган парол (auth.js)

ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0; -- парол алмашса ошади: эски кирганлар чиқиб кетади

-- «Фақат ўзиники» роллари (scope.js): бу логин қайси чорвадор ёки осеменатор картасига тегишли
ALTER TABLE users ADD COLUMN IF NOT EXISTS farmer_id INT REFERENCES farmers(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS inseminator_id INT REFERENCES inseminators(id) ON DELETE SET NULL;
-- Вилоят ва туман менежери: қайси ҳудудга масъул (туман менежерида иккаласи ҳам тўлдирилади)
ALTER TABLE users ADD COLUMN IF NOT EXISTS region_id INT REFERENCES regions(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS district_id INT REFERENCES districts(id) ON DELETE SET NULL;

-- Роллар: рухсатлар рўйхати ва асосий роллар roles.js да
CREATE TABLE IF NOT EXISTS roles (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  permissions TEXT[] NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS permissions (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  grants TEXT[] NOT NULL DEFAULT '{}',     -- қайси амалларни очади (roles.js)
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_roles_name ON roles(lower(name));

-- Рўйхатдан ўтиш аризалари (applications.js); phone: 998901234567
CREATE TABLE IF NOT EXISTS applications (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',      -- 'new' | 'approved' | 'rejected'
  user_id INT REFERENCES users(id) ON DELETE SET NULL,     -- тасдиқланганда яратилган фойдаланувчи
  decided_by INT REFERENCES users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT false; -- рақам SMS код билан тасдиқланганми
ALTER TABLE applications ADD COLUMN IF NOT EXISTS passport TEXT; -- AB1234567
ALTER TABLE applications ADD COLUMN IF NOT EXISTS address TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_app_open ON applications(phone) WHERE status='new';
-- Рақамга охирги юборилган код ва SMS чекловлари
CREATE TABLE IF NOT EXISTS sms_codes (
  phone TEXT PRIMARY KEY,
  code_hash TEXT,                          -- NULL — ишлатилган
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  sent_count INT NOT NULL DEFAULT 1,       -- first_at дан бери бир суткада
  first_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Click орқали йиллик обуна (click.js). must_pay — тўловсиз кира олмайди; paid_until — обунанинг охирги куни
-- Ариза тасдиқлангач SMS'да кетган бир марталик кириш коди (auth.js: newEntryCode)
ALTER TABLE users ADD COLUMN IF NOT EXISTS entry_code TEXT;      -- NULL — йўқ ёки ишлатилган
ALTER TABLE users ADD COLUMN IF NOT EXISTS entry_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS entry_tries INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_pay BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS paid_until DATE;
CREATE TABLE IF NOT EXISTS click_payments (
  id SERIAL PRIMARY KEY,                   -- Click'да merchant_trans_id
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  username TEXT NOT NULL,                  -- фойдаланувчи ўчирилса ҳам тўлов кимники экани қолади
  amount NUMERIC(14,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',      -- 'new' | 'prepared' | 'paid' | 'cancelled'
  click_trans_id BIGINT,
  start_date DATE,
  end_date DATE,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_click_user ON click_payments(user_id);
ALTER TABLE click_payments ADD COLUMN IF NOT EXISTS click_paydoc_id BIGINT; -- Click'даги тўлов рақами (чек ва қайтариш учун)
-- Обуна тарифлари: администратор «Обуна» бўлимида белгилайди
CREATE TABLE IF NOT EXISTS plans (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  months INT NOT NULL,
  price NUMERIC(14,2) NOT NULL,
  info TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- нарх ва муддат буюртмада ҳам туради: тариф кейин ўзгарса ёки ўчирилса, тўланган обуна ўзгармайди
ALTER TABLE click_payments ADD COLUMN IF NOT EXISTS plan_id INT REFERENCES plans(id) ON DELETE SET NULL;
ALTER TABLE click_payments ADD COLUMN IF NOT EXISTS plan_name TEXT;
ALTER TABLE click_payments ADD COLUMN IF NOT EXISTS months INT NOT NULL DEFAULT 12;
-- Чорвадор Click орқали тўласа, тўлов Биллингга ҳам ёзилади; NULL — қўлда киритилган
ALTER TABLE payments ADD COLUMN IF NOT EXISTS click_id INT REFERENCES click_payments(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_pay_click ON payments(click_id);

CREATE INDEX IF NOT EXISTS idx_animals_farmer ON animals(farmer_id);
CREATE INDEX IF NOT EXISTS idx_insem_animal ON inseminations(animal_id);
CREATE INDEX IF NOT EXISTS idx_insem_inseminator ON inseminations(inseminator_id);
CREATE INDEX IF NOT EXISTS idx_semtx_ins ON semen_transactions(inseminator_id);
CREATE INDEX IF NOT EXISTS idx_farmers_district ON farmers(district_id);
CREATE INDEX IF NOT EXISTS idx_ins_district ON inseminators(district_id);
CREATE INDEX IF NOT EXISTS idx_pay_farmer ON payments(farmer_id);
