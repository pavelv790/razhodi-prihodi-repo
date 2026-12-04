# Техническо описание — „Разходи-Приходи“

> Пълна техническа документация на приложението. Обхваща архитектура, съхранение
> на данни, всички модули (hooks, utils, компоненти), облачна синхронизация,
> резервни копия, PWA поведение, механизма за изрични потвърждения в раздел
> „Данни“, фините детайли по компоненти (§15) и цялата хронологична история на
> одитите и поправките (§16).
>
> Този файл замества и включва цялото съдържание на по-стария
> `Техническо_описание_20260719.docx`.

Последна актуализация: 2026-12-03 — автоматични тестове с Vitest (§3, §14.1, §16 „Автоматични тестове“); преди това
поправки на регресиите след одита (§9.2, §16 „Регресии след одита“); преди това (2026-12-02) — одит 2026-10 завършен (§16, „Одит 2026-10“; ръководство 1.9.8) и
функцията „Месечна проверка“ (§6.8).

---

## 1. Общ преглед

„Разходи-Приходи“ (кратко име „Финанси“) е безплатно уеб приложение (PWA) за
проследяване на лични приходи и разходи. Работи изцяло в браузъра, без бекенд по
подразбиране. Всички данни се пазят локално в **IndexedDB**. По желание
потребителят може да свърже **резервно копие в Облака (Supabase Storage)** за
автоматични облачни копия. (Google Drive беше премахнат на 2026-12-03 — §16.)

Основни възможности:

- Записване на разходи и приходи (категория, сума, дата, описание)
- История с филтри, сортиране, странициране (по 50)
- Бюджетни лимити (общ и по категории, с период)
- Месечна статистика и графики (recharts)
- Няколко независими профила (различни хора на едно устройство)
- Повтарящи се транзакции (наем, заплата и др.) с чакащи за потвърждение
- „Месечна проверка“ — правила „за месеца трябва да има поне N транзакции от този вид“, проверка на предходния месец при отваряне (§6.8)
- Импорт/експорт към Excel (`.xlsx`)
- Локални резервни копия (`.json`) и възстановяване с обработка на конфликти
- Облачни резервни копия: Облак (Supabase Storage, вход с имейл и парола)
- Напомняне за резервно копие на конфигурируем интервал
- Многоезичен потребителски интерфейс: само български

Версията, показвана на потребителя, е в
[`src/components/UserGuideModal.jsx`](src/components/UserGuideModal.jsx) (секция 1,
текстово поле „Версия …“). `package.json` държи `version: 0.0.0` и не се използва
за показване. Правило (по досегашната история): при издание, което променя поведението, което
потребителят вижда, последната цифра се вдига с 1 (1.9.6 → 1.9.7 → 1.9.8) в същия комит, в който се
обновява ръководството; поправки само в кода или в документите, без видима промяна — без нова версия.
Одит 2026-10 (много поправки една след друга) е отбелязан с една нова версия накрая — 1.9.8.
Поправките на регресиите след одита (Р-02, Р-03, Р-01) са под 1.9.9 — вдигната с Р-02; следващите
от тях не я вдигат отново, ако между тях няма публикуване. Премахването на Google Drive — 1.9.10.

---

## 2. Технологичен стек

| Слой | Технология |
|---|---|
| UI библиотека | React 19 (`react`, `react-dom`) |
| Билд/дев сървър | Vite 8 (`@vitejs/plugin-react`, Rolldown-базиран) |
| Стилове | Tailwind CSS 4 (`@tailwindcss/vite`), плюс `src/index.css` |
| Икони | `lucide-react` |
| Графики | `recharts` 3 |
| Excel | `exceljs` (запис) и `xlsx` / SheetJS (четене) |
| Локална база | IndexedDB (собствен тънък слой, без библиотека) |
| Облак | `@supabase/supabase-js` 2 (Auth + Storage) |
| PWA | `vite-plugin-pwa` (Workbox, `generateSW`) |
| Линтване | ESLint 9 (`@eslint/js`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`) |
| Тестове | Vitest 5 (само за разработка; папка `tests/`, §3 и §14.1) |

Няма TypeScript. Няма рутер. Няма state-мениджър — състоянието се държи в
`App.jsx` и в custom hooks.

### Зависимости: `npm audit` и `overrides`

`npm audit` дава **0** уязвимости към 2026-12-03 (С-04, С-04б; 22 → 0 в три комита — §16). Как се поддържа:
- Обновявай по име, в рамките на сегашните версии: `npm update <пакет>`. **Не** пускай голямо `npm update` и
  `npm audit fix` без имена (вдигат `react`, `recharts`, `supabase-js`, `tailwind`, `rolldown` и др.; при С-04 това беше върнато).
  `npm audit fix --force` понижава `vite-plugin-pwa` до 1.1.0 — не се прави.
- `package.json` има два `overrides`: `uuid` → `^11.1.1` (иска го `exceljs` със `^8.3.0`; `exceljs` вика само `v4`; 12+ е
  само ESM, а `exceljs` ползва `require`) и `workbox-build` → `glob` `^15.0.0` (`glob` 11.1.0 тегли уязвим `minimatch` 10.x).
  Правило „`minimatch` ≥ 11.0.8 за `glob`“ е опитано и отхвърлено: хващаше и `glob` 7.2.3 на `exceljs` (иска `minimatch` 3).
- Лок-файлът се прави на Windows, а Vercel строи на Linux: след всяка промяна провери, че Linux пакетите на `rolldown`,
  `lightningcss` и `@tailwindcss/oxide` са в `package-lock.json`, и пусни `npm ci --dry-run`.
- Браузърът зарежда `exceljs` като готов файл (`exceljs/dist/exceljs.min.js`, полето `browser`), в който `uuid` 8.3.2 е вграден;
  `overrides` го променя само в `node_modules` (за Node), не в приложението. Уязвимата част на `uuid` (`v3`/`v5`/`v6` с `buf`) не се вика.

### Защитни заглавия — `vercel.json`

Във Vercel всеки отговор получава заглавия от `vercel.json` (само там — локалният `npm run dev`/`preview` ги няма):
`Content-Security-Policy` (скриптове само от същия адрес; връзки само към `'self'` и `https://*.supabase.co`
(`https://www.googleapis.com` е махнат заедно с Google Drive, 2026-12-03); без `<object>` и вграждане в чужда страница), `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy` (без камера,
микрофон, местоположение, плащания). Ако приложението започне да ползва друг външен адрес (шрифт, друга услуга, друг
домейн на Supabase), той трябва да се добави в `connect-src`/`img-src`/`font-src`, иначе браузърът ще го блокира.
Стилове: `'unsafe-inline'` е нужен (вградени стилове на React). Прегледът на сигурността на облака — `docs/audit/СИГУРНОСТ_ОБЛАК_2026-12-03.md`.

---

## 3. Стартиране, билд, конфигурация

### Скриптове (`package.json`)

```bash
npm run dev       # dev сървър (Vite)
npm run build     # прод билд в dist/ (преди него `prebuild` изчиства dist — scripts/clean-dist.mjs)
npm run preview   # локален преглед на прод билда
npm run lint      # ESLint върху целия проект
npm test          # автоматичните тестове (Vitest), еднократно пускане — без watch
npm run test:watch  # същите тестове, но се пускат наново при всяка промяна на файл
```

**Тестове.** Vitest 5.1.2 е само в `devDependencies` — не влиза в приложението и не се пуска при `build`.
Настройката е в отделен `vitest.config.js` (среда `node`, само `tests/**/*.test.js`), за да не зарежда PWA и Tailwind
и да не пипа `vite.config.js`. Тестовете са в папка `tests/`, по един файл на модул (`money.test.js` за `src/utils/money.js` и т.н.),
и внасят `describe`/`it`/`expect` изрично от `vitest` (затова ESLint не иска настройка за тестовата папка). Виж §14.1 за
това какво покриват и какво не. Във Vercel и в git няма автоматично пускане на тестовете — пускат се на ръка (`npm test`).

### Environment променливи

Четат се от `import.meta.env` (Vite). Файл `.env` в основната папка:

```
VITE_SUPABASE_URL=<адрес на Supabase проекта>
VITE_SUPABASE_ANON_KEY=<anon/public ключ>
```

Образец: `.env.example` (в git). `.env` и `.env.*` са в `.gitignore` и `.env` **не се следи от git** (одит 2026-10, 7-11б; махнат с
`git rm --cached .env` — файлът остава на диска, а старите стойности остават в историята, те са публични по
дизайн). Във Vercel двете имена са в Project → Settings → Environment Variables (Production и Preview) —
оттам идват при всяко публикуване от git (Vite дава предимство на променливите на средата пред `.env`).
Нов компютър: копирайте `.env.example` като `.env` и попълнете стойностите. Ключът е само публичният `anon` —
никога `service_role`.

Използват се само в [`src/utils/supabase.js`](src/utils/supabase.js). Ако липсват, са празни
или адресът не е валиден `http(s)`, `createClient` не се вика (с `undefined` хвърля „supabaseUrl is
required“ още при зареждането — бял екран): `supabase` е „празна връзка“, `cloudConfigured` е `false`,
а в панела „Данни“ вместо „Облак“ излиза `CloudNotConfiguredNotice` с текст за човека,
който поддържа приложението (§7.4, одит 2026-10, 7-11). Останалото (транзакции, Excel, резервно копие
във файл) работи. Стойностите се вграждат при построяването — без ново публикуване нищо не се променя.

`vite.config.js`:

- `build.commonjsOptions.transformMixedEsModules: true` — нужно за SheetJS tarball.
- `define: { "process.env": {} }` — глушител за библиотеки, които четат `process.env`.
- `VitePWA`:
  - `registerType: "prompt"`, `injectRegister: false` — регистрацията на Service
    Worker се прави ръчно в `App.jsx` чрез `virtual:pwa-register`.
  - `workbox.globPatterns`: прекешва `js,css,html,ico,png,svg,json,woff2`.
  - `workbox.navigateFallback: "index.html"` — SPA fallback.
  - `manifest`: име, `lang: "bg"`, `id: "/"`, `theme_color #3b82f6`, `display: standalone`; икони
    `/icon-192.png` (192×192) и `/icon-512.png` (512×512) с `purpose: "any"` и `/icon-maskable-512.png`
    (512×512, `purpose: "maskable"` — цялата картина е смалена на 83% върху фона #99D9EA, за да не се реже
    върхът на звездата от маската на Android) (одит 2026-10, 6-19).

### Supabase — изисквана инфраструктура

За да работи облачната част, в Supabase проекта трябва да има:

- **Auth**: включен Email провайдър. Redirect URL = `window.location.origin` (линковете от имейл —
  смяна на парола). Регистрациите са затворени (§7.5). Google OAuth провайдърът вече не е нужен
  (Google Drive е премахнат 2026-12-03) — по желание се изключва в Authentication → Sign In / Providers.
- **Storage bucket** с име `finances-backup` и политики (RLS), които позволяват на
  вписан потребител да чете/пише/трие само в папка `"<неговото user id>/"`.

---

## 4. Архитектура и поток на данните

```
                       ┌───────────────────────────────┐
                       │            App.jsx            │  (единствен компонент-контейнер)
                       │  — държи модалното състояние   │
                       │  — оркестрира възстановяване   │
                       │  — auto-sync ефекти           │
                       └───────────────┬───────────────┘
                                       │ props / callbacks
        ┌────────────┬────────────┬────┴───────┬────────────┬─────────────┐
        ▼            ▼            ▼            ▼            ▼             ▼
  useProfiles  useTransactions useCategories useBudgets useCurrency  useRecurring
  useSavedFilters  useMonthlyChecks  useSupabaseStorage
        │            │            │            │            │             │
        └────────────┴──────┬─────┴────────────┴────────────┴─────────────┘
                            ▼
                    utils/db.js  →  IndexedDB (finance_db, версия 10)
```

Ключови правила:

- **Всеки hook, обвързан с профил, приема `activeProfileId` като аргумент.** При
  смяна на профила hook-ът зарежда данните наново и `isLoaded` е `false`, докато не
  са заредени **за същия профил** (`loadedForProfileRef` или профилът, пазен заедно
  със списъка). Провалено четене не е „няма данни“: `isLoaded` остава `false`, нищо
  не се записва и не се качва в облака, а горе излиза червената лента (одит 2026-10,
  1А-01, 1А-11, 1Б-01).
- **Всяка операция с базата минава през `runTx`** (`utils/db.js`, §5.1): една
  IndexedDB транзакция, която или минава цялата, или се отменя и отхвърля промиса.
- **Как се записва:**
  - транзакции — auto-save 300 ms след промяна (`replaceByProfile`: четене и запис в
    една транзакция, само записите на профила); при скриване на таба, `pagehide` и
    смяна на профил — веднага, а при скриване/затваряне и снимка в localStorage
    (`pending_transactions_flush`), която се записва при следващото зареждане (§6.2);
  - категории, валута и бюджети — веднага при промяна на state, само ако са заредени
    за същия профил;
  - повтарящи се, запазени филтри и правилата на „Месечна проверка“ — всеки запис
    поотделно, а списъкът в state се сменя само при успешен запис;
  - при възстановяване и при преименуване/изтриване на категория — директни записи,
    които връщат `true`/`false`, за да може провалът да се каже на потребителя.
- **Мулти-профилни store-ове** (`transactions`, `recurring`, `saved_filters`,
  `monthly_checks`) държат записите на всички профили; заменят се само записите на
  един профил (`replaceByProfile`). Две отворени копия на приложението пак могат да си
  презапишат промените — затова предупреждението за втори раздел (§12).
- `App.jsx` изчаква всички `isLoaded` флагове (`profilesLoaded`, `transactionsLoaded`,
  `categoriesLoaded`, `filtersLoaded`, `currencyLoaded`, `budgetsLoaded`,
  `recurringLoaded`, `monthlyChecksLoaded`), преди да пусне auto-sync ефектите.

---

## 5. Съхранение на данни

### 5.1 IndexedDB — `utils/db.js`

- Име: `finance_db`, версия: **10** (10 — добавен store `monthly_checks`; старите store-ове не се пипат).
- `openDB()` е синглтон (`dbPromise`). Промисът се нулира при грешка при отваряне, а
  връзката се „забравя“ и когато браузърът я затвори (`db.onclose`, напр. iOS Safari
  след връщане от фон) или по-нова версия в друг раздел поиска да я освободим
  (`onversionchange`) — следващото `openDB()` отваря нова (одит 2026-10, 1А-06).
- `runTx(storeName, mode, fn)` — изпълнява `fn(store, tx)` в една транзакция и чака
  `oncomplete`; връща резултата (ако `fn` върне `IDBRequest` — неговия `result`).
  Грешка, `abort` или изключение във `fn` отменят транзакцията и отхвърлят промиса.
  Ако кешираната връзка е затворена (`InvalidStateError`), отваря нова и опитва още
  веднъж. Съобщението към потребителя (`reportDBError`) е работа на извикващия.
- `replaceByProfile(storeName, profileId, records)` — заменя записите на един профил
  (празен списък — само ги изтрива) с четене и запис в **една** транзакция, без да пипа
  другите профили (одит 2026-10, 1А-10).
- `runMultiTx(storeNames, mode, fn)` — същото като `runTx`, но върху няколко store-а в **една**
  транзакция (`fn(tx)`): всичко или нищо. `runTx` и `runMultiTx` споделят вътрешната `runInTx`.
- `deleteProfileData(profileId)` — изтрива профила и всичките му данни във всички 9 store-а в **една**
  транзакция: `categories`, `currency`, `budgets`, `last_filter` и `profiles` — по ключ профила;
  `transactions`, `recurring`, `monthly_checks`, `saved_filters` — по полето `profileId`. При грешка не е
  изтрито нищо (одит 2026-10, 1А-12).
- `onupgradeneeded` създава всички store-ове, ако липсват (без миграции на данни).
- `req.onblocked` → `alert`, че приложението е отворено в друг таб със стара
  версия.
- Провалени записи се сигнализират през `reportDBError()` → callback, регистриран
  с `onDBWriteError()` (в `App.jsx` вдига червена лента). При `QuotaExceededError`
  callback-ът получава `{ quota: true }` и лентата казва „Няма място на устройството“.

| Store | `keyPath` | Съдържание на записа |
|---|---|---|
| `transactions` | `id` | `{ id, profileId, type, category, amount, date, description }` |
| `categories` | `type` | `{ type: <profileId>, categories: { expense: string[], income: string[] } }` — забележка: `type` държи `profileId` |
| `saved_filters` | `id` | `{ id, name, profileId, fromDate, toDate, categories, description }` |
| `currency` | `id` | `{ id: <profileId>, currency: "EUR"|…, rate: number }` |
| `budgets` | `id` | `{ id: <profileId>, totalLimit, categoryLimits, fromDate, toDate }` |
| `profiles` | `id` | `{ id, name, createdAt }` |
| `recurring` | `id` | виж §6.7 |
| `last_filter` | `id` | `{ id: <profileId>, fromDate, toDate, categories, description }` — store, добавен във версия 9 на базата |
| `monthly_checks` | `id` | правилата на „Месечна проверка“ на всички профили (всяко с `profileId`) — виж §6.8; store, добавен във версия 10 на базата |

### 5.2 localStorage ключове

| Ключ | Тип / стойност | Смисъл |
|---|---|---|
| `active_profile_id` | string | ID на активния профил |
| `data_panel_open` | `"true"`/`"false"` | Дали панелът „Данни“ е разгънат |
| `pie_threshold` | число (%) | Праг за Pie chart в `ChartsModal` — категории под него отиват в „Други“ |
| `backup_reminder_interval` | `"off"|"weekly"|"monthly"|"quarterly"` | Интервал за напомняне за резервно копие |
| `last_backup_reminder_date` | ISO дата | Кога за последно е показано напомнянето |
| `last_local_backup_date` | ISO дата | Кога за последно е свалян локален `.json` |
| `last_supabase_upload_date` | ISO дата | Последно качване в Облака |
| `supabase_storage_settings` | JSON `{ autoSync }` | Режим на авто-качване за Облака (`off`/`onChange`/`daily`) |
| `supabase_storage_enabled` | `"true"`/`"false"` | Активирано ли е резервното копие в Облака |
| `supabase_daily_backup_last` | `YYYY-MM-DD` | Ден на последното „daily“ качване в Облака |
| `pending_transactions_flush` | JSON `{ profileId, ts, transactions }` | Последните незаписани транзакции при скриване/затваряне на таба; записват се при следващото зареждане на профила и се трият след успешен запис (§6.2) |
| `supabase_last_upload_counts` | JSON `{ [profileId]: брой }` | Брой транзакции по профил при последното успешно качване — за пазача при рязко намаляване (§9.2) |
| `supabase_deleted_all_profiles` | JSON `{ [profileId]: брой }` | Профили след „Изтрий всички данни“ с броя транзакции преди изтриването; докато са по-малко, качването пита (§9.2) |
| `supabase_unsynced_change_at` | JSON `{ [profileId]: timestamp }` | Некачени промени по профил при „При всяка промяна“ — качват се при връщане на интернета, свързване или отваряне (§9.2) |
| `supabase_existing_copy_answered` | ISO дата | Отговорено е „Възстанови“ на въпроса за съществуващо копие при първо качване от устройството (§9.3) |
| `monthly_check_shown_day` | JSON `{ [profileId]: "ДД/ММ/ГГГГ" }` | „Месечна проверка“: денят, в който автоматичният прозорец е показан за профила — най-много веднъж на ден (§6.8) |
| `monthly_check_ok_month` | JSON `{ [profileId]: "ГГГГ-ММ" }` | „Месечна проверка“: проверяваният месец, за който е показано зеленото „всичко е въведено ✓“ — веднъж за месеца (§6.8) |

Записите на премахнатия Google Drive (`google_drive_token`, `google_drive_settings`, `drive_daily_backup_last`,
`last_drive_upload_date`, `drive_last_upload_counts`, `drive_deleted_all_profiles`, `drive_existing_copy_answered`,
`drive_unsynced_change_at`, `cross_service_switch_expected_until`) вече не се четат и не се пишат. Кодът, който ги чистеше при стартиране
(`legacyGoogle.js`), е махнат на 2026-12-04 (§7.7); ако ги има на устройство, са безобидни остатъци.

### 5.2.1 sessionStorage ключове

| Ключ | Тип / стойност | Смисъл |
|---|---|---|
| — | — | Приложението вече не пише в sessionStorage. Записите на премахнатия Google Drive (`pending_auto_upload_notice_drive`, `google_oauth_pending`) вече не се чистят от кода (§7.7) |

### 5.3 Формат на резервното копие (`.json`)

Генерира се от `App.buildBackupData()` и `utils/backup.js → exportBackup()`.
`version: "1.7"` (1.7 — добавено `monthlyChecks`).

```jsonc
{
  "version": "1.7",
  "date": "<ISO>",
  "profiles": [{ "id", "name", "createdAt" }],
  "activeProfileId": "<id>",
  "transactions": [ /* всички профили */ ],
  "expenseCategories": ["…"],        // категории на активния профил (обр. съвместимост)
  "incomeCategories": ["…"],
  "profileCategories": { "<profileId>": { "expense": [], "income": [] } },
  "savedFilters": [ /* всички профили */ ],
  "currency": "EUR", "rate": 1,      // на активния профил (обр. съвместимост)
  "budgets": { /* на активния профил */ },
  "profileCurrencies": { "<profileId>": { "currency", "rate" } },
  "profileBudgets": { "<profileId>": { "totalLimit", "categoryLimits", "fromDate", "toDate" } },
  "recurringItems": [ /* всички профили */ ],
  "monthlyChecks": [ /* правилата на „Месечна проверка“ на всички профили, виж §6.8 */ ]
}
```

`monthlyChecks` е незадължително: копие без него (до 1.6) се възстановява нормално и не пипа
правилата на устройството. При проверката на копието (`validateAndMigrateBackup`) всяко правило
минава през `normalizeCheck` (неправилните отпадат), правило без `id` получава
`check_restored_<Date.now()>_<n>`, а при старо копие без профили правилата отиват в профила
„По подразбиране“.

`importBackup()` само чете JSON-а. Проверката е във `validateAndMigrateBackup()`
(`utils/backup.js`) — обща за файл и Облака (одит 2026-10, 2А-06, 2А-20,
3-15): задължителни са масивите `transactions`, `expenseCategories`,
`incomeCategories`; незадължителните списъци (`savedFilters`, `recurringItems`,
`monthlyChecks`) остават липсващи, ако ги няма (тогава възстановяването не ги пипа);
профил без име получава „Без име“; непълен `profileCategories` се допълва от общите
категории; валутите минават през `validCurrency`. Стари копия без `profiles` се
мигрират към един профил „По подразбиране“ с `id = "profile_default_legacy"`; празно
копие (без профили и без данни) се отхвърля със съобщение.

---

## 6. Модели на данни и hooks

Всички hooks са в [`src/hooks/`](src/hooks). Общ шаблон: `load*` при монтиране/смяна
на профил, `save*` с ефект при промяна на state. Изтриването на профил е едно — `deleteProfileData`
в `db.js` (по-долу); отделни `deleteProfile*` функции по hooks вече няма.

### 6.1 `useProfiles()`

Не приема аргумент. Държи `profiles`, `activeProfileId`, `activeProfile`.

- `createProfile(name)` — trim, проверка за дубликат по име (case-insensitive),
  `id = "profile_" + Date.now()`, новият става активен. Връща `{ ok: true, profile }` или
  `{ ok: false, reason }` — `"empty"`, `"exists"`, `"busy"`, `"save"`. Профил, който не е записан в
  базата (`saveOne` → `false`), не се добавя и не става активен (1А-13б). `busyRef` не допуска две
  записвания на профил едновременно: второ извикване (двойно натискане на „Създай“) връща `"busy"` —
  иначе се създаваха два профила с едно име, а при една и съща милисекунда и с едно id (1А-13).
- `switchProfile(id)`, `deleteProfile(id)` (само в паметта — махва профила от списъка и превключва към
  първия останал или `null`; записът в базата вече е изтрит от `deleteProfileData`), `renameProfile(id, newName)` (същият формат на отговора и същата защита; при провален запис
  името не се сменя),
  `addOrUpdateProfile(profile)` — upsert, ползва се при възстановяване.
- `activeProfileId` се персистира в `localStorage["active_profile_id"]`.
- Ако няма профили, `App.jsx` отваря `ProfileModal` без бутон за затваряне.
- `handleDeleteProfile` (в `App.jsx`) вика `deleteProfileData` (`db.js`) — транзакциите, повтарящите се,
  правилата на „Месечна проверка“, категориите, филтрите, валутата, бюджетите, последния филтър и самият
  профил се трият в **една** транзакция: всичко или нищо (1А-12). Връща `true`/`false`. Чак при успех се
  чистят записите на профила в localStorage (двата ключа на „Месечна проверка“ — §5.2 — и чакащата
  снимка на транзакциите) и профилът се маха от списъка (`deleteProfile`); при провал — `reportDBError()`
  и `false`, профилът и данните му остават цели. Изтриването на активния профил сменя активния към
  първия останал, а hooks-овете зареждат наново — нищо не се записва обратно (проверено в браузъра).

### 6.2 `useTransactions(profileId)`

- Модел: `{ id, profileId, type: "expense"|"income", category, amount, date: "DD/MM/YYYY", description }`.
  `amount` винаги е в **EUR** (конверсията става във формата преди добавяне).
- `id = "<Date.now()>-<random base36>"`. Поредица от копирани/възстановени/внесени
  транзакции получава id-та с пореден номер (`assignOrderedIds`, `copyWithNewIds`),
  за да се пази редът им в рамките на деня (одит 2026-10, 2А-16).
- Сортиране `sortByDate`: по дата низходящо; при равна дата по-голямото `id` е
  по-горе; невалидна дата — в края.
- **Зареждане:** `loadSeqRef` пренебрегва закъсняло зареждане на стар профил;
  `loadedForProfileRef` казва за кой профил са данните в паметта — без него при смяна
  на профил данните на стария се записваха под новия (1А-01). Транзакция, добавена,
  докато зареждането тече, не се губи (1А-03). Масивът, току-що прочетен от базата
  (`savedSnapshotRef`), не се записва обратно (1Б-04).
- **Запис:** 300 ms след промяна → `replaceByProfile` (само записите на профила).
  При смяна на профил/unmount чакащият запис тръгва веднага (асинхронно). При
  `visibilitychange` → `hidden` и `pagehide` таймерът се спира, записът тръгва веднага
  и последните данни се пазят и в `localStorage["pending_transactions_flush"]`
  (localStorage се записва синхронно, а IndexedDB транзакцията може да бъде прекъсната
  при затваряне). При следващото зареждане на профила снимката заменя прочетеното и се
  записва; трие се след успешен запис (1А-08).
- API: `addTransaction`, `editTransaction`, `deleteTransaction`,
  `deleteTransactionsByCategory(name, type)` и
  `renameTransactionsCategory(oldName, newName, type)` (записват директно и връщат
  `true`/`false`; ползват се при изтриване/преименуване на категория),
  `replaceAllTransactions(list, overrideProfileId?)` (директен запис, `true`/`false`),
  `addTransactions(list)`, `forgetPendingTransactions(id)` (чисти чакащата снимка в localStorage след изтриване на профил),
  `getFilteredTransactions(filters)`, `getSummary(list)` → `{ income, expense, balance }`.
- Филтърът в `getFilteredTransactions`: диапазон дати (`parseDate`; транзакция с
  невалидна дата отпада при зададен период), категории като ключове
  `"<name>::<type>"`, търсене по описание (частично, case-insensitive). Само „От дата“
  няма горна граница — влизат и бъдещи дати.

### 6.3 `useCategories(profileId)`

- Данните са в store `categories`, ключ `type = profileId`, стойност
  `{ categories: { expense: [], income: [] } }`.
- Ако няма запис за профила → зареждат се `DEFAULT_EXPENSE_CATEGORIES` /
  `DEFAULT_INCOME_CATEGORIES` от [`src/constants/categories.js`](src/constants/categories.js).
- `sortCategories` — азбучно по български (`localeCompare("bg")`).
- `loadedForProfileRef` пази срещу запис със стари данни при бърза смяна на
  профил. Запис без `categories` (повреден) се чете като липсващ — категориите по
  подразбиране.
- API: `addCategory`, `editCategory`, `deleteCategory`,
  `addCategoriesFromImport(type, list)` (обединяване без повторения по главни/малки
  букви, съществуващото изписване се пази — 1А-16),
  `setExpenseCategoriesFromBackup`, `setIncomeCategoriesFromBackup`.
- Експортирани модулни функции: `saveToDB(profileId, expense, income)` (алиас
  `saveCategoriesDirectly` в `App.jsx`).

### 6.4 `useBudgets(profileId)`

- Модел: `{ totalLimit: string, categoryLimits: { [cat]: string }, fromDate, toDate, autoMonth? }`.
  По подразбиране период = текущият месец (`getFirstDayOfMonth` / `getLastDayOfMonth`).
  Периодът **не** се превърта сам, освен при `autoMonth: true` („Винаги текущ месец“):
  тогава се сверява с календарния месец при зареждане, при промяна и при връщане в
  раздела (одит 2026-10, 4-14). Картата „Разходи“ показва периода на лимитите.
- API: `updateBudgets(obj)`, `restoreBudgets(obj)` (директен запис, `true`/`false`).
  Store `budgets`, ключ `id = profileId`.
- Изчисления/предупреждения за надскочен лимит са в
  [`SummaryCards.jsx`](src/components/SummaryCards.jsx).

### 6.5 `useCurrency(profileId)`

- Модел: `{ currency: string, rate: number }`. По подразбиране `EUR` / `1`.
- `convert(amount)`: ако `currency === "EUR"` → сумата; иначе `amount / rate` — и в двата случая
  закръглено до цента с `roundCents` (§7.18; 1,005 → 1,01). Тоест `rate` е „колко единици чужда
  валута за 1 EUR“.
- API: `updateCurrency(cur, rate)`, `resetToEur()`, `restoreCurrency(cur, rate)`
  (директен запис, `true`/`false`). `validCurrency(currency, rate)` (експортирана) —
  неизвестна валута или невалиден курс → EUR/1; ползва се и при проверката на копие.
- Store `currency`, ключ `id = profileId`.

### 6.6 `useSavedFilters(profileId)`

- Store `saved_filters`, всеки запис има `profileId`. `id = "<Date.now()>"`.
- API: `saveFilter(name, filter)`, `deleteFilter(id)`,
  `restoreFilters(list, targetProfileId?)` (запазва чуждите профили; `true`/`false`),
  `renameCategoryKey(oldKey, newKey)` и `removeCategoryKey(key)` (при преименуване/
  изтриване на категория — в една транзакция; филтър, в който не остава нищо, се
  изтрива), `setSavedFilters` (директен сетер, ползва се при merge възстановяване).
- Експортирано: `isEmptyFilter(f)`.

### 6.7 `useRecurring(profileId)`

- Модел на запис:
  ```jsonc
  {
    "id": "recurring_<Date.now()>",
    "profileId": "<id>",
    "type": "expense"|"income",
    "category": "…",
    "amount": <number>,
    "description": "…",
    "period": "daily"|"weekly"|"monthly"|"yearly"|"custom",
    "customDays": <number|undefined>,   // само при period="custom"
    "startDate": "DD/MM/YYYY",
    "endDate": "DD/MM/YYYY"|"",
    "variableAmount": <bool>,            // сумата се въвежда при всяко потвърждение
    "lastAdded": "DD/MM/YYYY"|null
  }
  ```
- **Алгоритъм за чакащи (`getPendingDates(item, today)`)** (одит 2026-10, 4-10, 4-11):
  1. Графикът винаги се смята **от началната дата** със същата стъпка
     (`getScheduleDate(item, start, index)`), не от предишната дата — затова денят се
     пази: 31-во → последният ден на късите месеци, 29.02 → 28.02 в невисокосна година и
     пак 29.02 във високосна.
  2. Стъпки: `daily` +1 ден, `weekly` +7, `monthly` +1 месец, `yearly` +1 година,
     `custom` + `getCustomDays(item)` дни (цяло число ≥ 1; старите дробни се режат).
  3. Предлагат се датите след `lastAdded`, не след днес и не след `endDate`. Смяна на
     началната дата мести графика, но вече добавените периоди (≤ `lastAdded`) не се
     предлагат пак. Повредена `endDate`/`lastAdded` → нищо (иначе би се добавяло без
     край). Най-много 366 дати наведнъж (`MAX_PENDING`), общ предпазител 5000 стъпки.
- `getPendingTransactions()` (в hook-а) обхожда всички записи и връща плосък
  списък от `{ recurringId, profileId, date, type, category, amount, variableAmount, description }`.
- API: `addRecurring`, `editRecurring`, `deleteRecurring` (`true`/`false`, списъкът се
  сменя само при успешен запис), `renameCategory(type, oldName, newName)`,
  `markAsAdded(datesById)` (всички в една транзакция; чете записите от базата и
  маркира записа на профила, за който е бил чакащият — 1А-02, 7-04),
  `restoreRecurring(items, targetProfileId?)`.
- В `App.jsx` ефект следи за чакащи само със списъка на текущия профил и отваря
  `PendingRecurringModal`, когато няма друг блокиращ прозорец (вкл. възстановяване,
  което тече — `restoreInProgress`). Проверява се и при нов ден в отворено приложение
  (`pendingCheckDay`, 1Б-03). „Добави избраните“ добавя избраните и вика `markAsAdded`
  за **всеки** `recurringId`; „Затвори“/„×“ само отлагат чакащите до нов ден или до
  нова чакаща дата (4-07); „Пропусни всички“ ги маркира след потвърждение. Чакащите
  излизат преди „Месечна проверка“ и преди напомнянето за копие (6-09). Ако междувременно
  профилът е сменен (възможно само с клавиатура — Tab излиза зад прозореца, 6-08),
  „Добави избраните“ не добавя и не маркира нищо (1А-02), а брояч `pendingRecheck` пуска
  проверката наново — чакащите на новия профил излизат веднага (1Б-03в).

### 6.8 „Месечна проверка“ — `useMonthlyChecks(profileId)` и `utils/monthlyCheck.js`

Целта: да се хванат забравени ежемесечни разходи/приходи (наем, ток, заплата) и двойно въведени
транзакции. Потребителят задава правила „за месеца трябва да има поне N транзакции от този вид“;
при отваряне се проверява предходният календарен месец.

**Модел на правило** (store `monthly_checks`, `keyPath: "id"`):

```jsonc
{
  "id": "check_<Date.now()>",
  "profileId": "<id>",
  "type": "expense"|"income"|"any",     // "any" — „Без значение“: броят се и двата типа
  "category": "…",
  "description": "…",                   // "" — без значение; иначе частично, без главни/малки букви
  "minCount": 1…999,                    // MAX_MIN_COUNT
  "warnIfMore": true,                   // повече от minCount → оранжево „повече от очакваното“
  "active": true,                       // изключено правило не се проверява
  "skippedMonths": ["ГГГГ-ММ"],         // „Не очаквам за <месец>“
  "startMonth": "ГГГГ-ММ"|null          // месецът на създаване — автоматичната проверка почва от него
}
```

**`utils/monthlyCheck.js`** — чисти функции, без база и без React:

- `normalizeCheck(raw)` — уеднаквява правило от базата или от копие; `null`, ако няма валиден тип
  или категория; липсващите полета получават стойностите по подразбиране (`minCount` 1…999,
  `warnIfMore`/`active` — `true`, `skippedMonths` без повторения и подредени).
- `checkKey(rule)` — `тип::категория::описание` (trim, малки букви): „едно и също правило“ —
  забрана за две еднакви правила в `MonthlyChecksModal`, „Обедини“ при възстановяване и
  сравнението в прозореца „Ще бъдат изтрити или променени данни“.
- `matchesCheck(rule, t)` — тип (освен при `any`), категория през `sameCategory`
  (`utils/categoryMatch.js`), описание — частично.
- `evaluateChecks(rules, transactions, year, month, { automatic })` — резултатите на активните
  правила за месеца (`month` 0–11), подредени по `STATUS_ORDER`: `missing` (червено), `more`
  (оранжево, само при `warnIfMore`), `skipped` (по-малко, но месецът е „Не очаквам“ — сиво), `ok`.
  `automatic: true` пропуска правилата със `startMonth` след проверявания месец. Всеки резултат носи
  `matches` и `duplicateIds` (транзакции с еднакви тип, дата и сума — „← еднакви“).
- `hasHistoryUntil(transactions, year, month)` — има ли транзакция с дата до края на месеца; без
  такава автоматичната проверка мълчи (нов профил, след „Изтрий всички данни“ — вариант Г).
- Помощни: `getPreviousMonth`, `getCurrentMonthKey`, `monthKey`, `isMonthKey`, `formatMonthLabel`,
  `capitalizeFirst`, `ruleTitle`, `TYPE_LABELS`, `TYPE_BADGE`, `hasMissing`.

**`hooks/useMonthlyChecks.js`** — устроен като `useRecurring`: един store за всички профили, всяко
правило се записва поотделно (`put`/`delete`), а списъкът в state се сменя само при успешен запис.
Списъкът се пази заедно с профила, за който е зареден (`loaded.profileId`), затова веднага след смяна
на профил `isLoaded` е `false` и `checks` е празен. Провалено четене не е „няма правила“ (`isLoaded`
остава `false`, червената лента).

- API: `checks`, `isLoaded`, `addCheck(fields)` (`startMonth` = текущият месец), `editCheck(id, updates)`,
  `deleteCheck(id)`, `setMonthSkipped(id, key, skipped)`,
  `renameCategory(type, oldName, newName, { includeAny })` (всички в една транзакция),
  `restoreChecks(items, targetProfileId)` (заменя правилата на профила; `true`/`false`).

**Компоненти:**

- `MonthlyChecksModal` — правилата (добавяне, редакция, изключване, изтриване; „⚠ Категорията вече
  не съществува“, ако категорията я няма в списъка) и „Провери сега“ за избран месец (по
  подразбиране — предходния; всички активни правила, без `startMonth`). Бутонът „Месечна проверка“
  е до „Повтарящи се транзакции“ и не реагира, докато е отворен прозорецът с чакащите.
- `MonthlyCheckResults` — списъкът с резултати, общ за „Провери сега“ и автоматичния прозорец;
  „Не очаквам за <месец>“ / „Върни — очаквам за <месец>“.
- `MonthlyCheckPrompt` — автоматичният прозорец „Проверка за <месец>“: „Добави транзакция“ и
  „Разбрах“ затварят до следващия ден, „Промени правилата“ отваря `MonthlyChecksModal`.

**Автоматична проверка (`App.jsx`):** `autoCheckMonth = getPreviousMonth(parseDate(pendingCheckDay))`
— и при нов ден без презареждане. `autoCheckResults` се смятат само при заредени правила и транзакции
и при `hasHistoryUntil`. Ефектът чака заредени повтарящи се и не излиза, докато има чакащи повтарящи
се (освен отложените с „Затвори“ за деня), напомняне за копие или друг блокиращ прозорец
(`otherModalOpen`); самият `monthlyPrompt` е в `otherModalOpen`, затова напомнянето за копие идва
след него. Има `missing` → прозорецът, най-много веднъж на ден за профил (`monthly_check_shown_day`);
иначе — зелено съобщение веднъж за месеца (`monthly_check_ok_month`). Оранжевото само по себе си
не отваря прозореца.

**Категории и профили:** `getMonthlyCheckUsage(type, name)` — правилата, които следват категорията:
от същия тип винаги, „Без значение“ — само ако другият тип няма категория със същото име (иначе
остават към нея; `CategoryManager` показва бележка). Преименуването е част `checks` в
`applyCategoryRename` (с „Опитай пак“ при провал). При изтриване на категория правилата остават с
„Категорията вече не съществува“. `handleDeleteProfile` трие правилата на профила (в общата транзакция на `deleteProfileData`) и записите
му в двата ключа от §5.2. „Изтрий всички данни“ не трие правилата.

**Резервни копия (формат 1.7, §5.3):**

- `buildBackupData` чете `monthly_checks` от базата за всички профили (всяко правило се записва
  веднага, базата е актуална и за отворения профил); `offerActiveProfileBackup` — правилата на
  отворения профил от паметта (чака и `monthlyChecksLoaded`); аварийното копие на `ErrorBoundary`
  също чете store-а.
- `normalizeBackupProfileIds` пренасочва `profileId` и на правилата (само ако копието ги има).
- `finishRestoreForProfile`: копие без `monthlyChecks` не пипа правилата. „Замести“ — правилата от
  копието; „Обедини“ — `mergeMonthlyChecks`: едно и също правило (по `id` или по `checkKey`) не се
  дублира — остава това от устройството, а `skippedMonths` от двете се събират; новите от копието
  се добавят. `restoreNewProfiles` — правилата на новия профил. И в двата случая `withFreeIds(...,
  "check_")` дава нов `id` на правило, чийто `id` е зает от друг профил.
- `buildRestoreLossReport` → `checks` (`diffRecords` по `checkKey`, полета `type`, `category`,
  `description`, `minCount`, `warnIfMore`, `active`, `skippedMonths`; `startMonth` не се сравнява);
  копие без правила — без разлики. `hasRestoreLoss` брои изчезващите и променените правила;
  `RestoreLossModal` ги показва („Месечна проверка: …“ и три списъка в „Покажи всички разлики“).
- Авто-качването в Облака чака `monthlyChecksLoaded`, а `monthlyChecks` е в моментната снимка
  — промяна само в правило също се качва.

Решения на потребителя (2026-11): проверява се само предходният календарен месец; „поне N“;
„Предупреди, ако са повече“ — включено по подразбиране; описанието — частично, без главни/малки;
„Не очаквам за <месец>“ спира напомнянето за правилото и месеца; ново правило важи от месеца на
създаването си; при възстановяване категориите на правилата не се добавят в списъка с категории
(правило с липсваща категория остава с предупреждението); при „Обедини“ еднаквото съдържание се
слива без въпрос (две еднакви правила броят едни и същи транзакции).

---

## 7. Utility модули (`src/utils/`)

### 7.1 `db.js`
Виж §5.1.

### 7.2 `formatters.js`

Датите в приложението са низове `"DD/MM/YYYY"`.

- `formatAmount(n)` — `Intl.NumberFormat("bg-BG")`, 2 знака.
- `formatDate`, `parseDate` (→ `Date` или `null`), `autoFormatDate` (вкарва `/`
  докато се пише), `isValidDate` (строга проверка за реална дата).
- `getTodayString`, `getFirstDayOfMonth(date?)`, `getLastDayOfMonth(date?)`.

### 7.3 `backup.js`

- `exportBackup(...)` — сглобява обекта (version 1.7), сваля Blob като
  `Финанси_Backup[_<profileName>]_DD.MM.YYYY.json`. Името на профила минава през
  `profileFileSuffix` (§7.16).
- `importBackup(file)` — `FileReader` → `JSON.parse`. Връща промис със суровите
  данни или отхвърля с четимо съобщение.
- `validateAndMigrateBackup(raw)` — проверка и уеднаквяване на копието, обща за файл
  и Облака; при негодно копие хвърля с текст за потребителя (виж §5.3).
- Свалянето: връзката е в страницата по време на клика, а файлът се освобождава след
  60 s — Safari на iPhone започва свалянето по-късно (одит 2026-10, 5-19б).

### 7.4 `supabase.js`
`createClient(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)` — единствен споделен клиент. Експортира и
`cloudConfigured` (двете стойности са налични, адресът е `http(s)`). При `false` `supabase` е „празна
връзка“ (`createUnavailableClient`): `getSession` → няма сесия, `onAuthStateChange` → празен абонамент,
`signOut` → успех, останалите (`signInWithPassword`, `signUp`, `getUser`,
`resetPasswordForEmail`, `updateUser`, всяко действие на `storage`) връщат `{ data: null, error }` със
„Облакът не е включен в тази версия на приложението.“ — така приложението тръгва, а
извикващите (които вече обработват `error`) не се променят. `App.jsx` чете `cloudConfigured` и показва
`CloudNotConfiguredNotice` вместо раздела „Облак“ (одит 2026-10, 7-11).

### 7.5 `supabaseAuth.js`

- `signUpWithEmail`, `signInWithEmail`, `getCurrentSession`, `resetPassword(email)`
  (redirect към `window.location.origin`; валидира имейла преди извикване на
  Supabase, за да не се връщат англ. съобщения).
- `signOutFromSupabase()` — изход **само от това устройство** (`scope: "local"`; по
  подразбиране auth-js излиза от всички устройства — одит 2026-10, 3-11). Без връзка
  хвърля и потребителят остава вписан.
- Регистрация с включено потвърждение по имейл не дава сесия: приложението казва
  „Изпратихме имейл за потвърждение“, а не „успешна“ (3-12).
- Забравена парола: `resetPassword` праща имейл с линк; при отваряне на линка
  `supabase.auth.onAuthStateChange` получава събитие `PASSWORD_RECOVERY` →
  `useSupabaseStorage` вдига `showNewPassword` (форма за нова парола) →
  `updatePassword()` вика `supabase.auth.updateUser({ password })`. Развален или
  изтекъл линк (грешка в адреса) се съобщава и се маха от адреса (3-14б):
  `takeCloudLinkError()` в `supabaseAuth.js` (до 2026-12-03 беше в `googleDrive.js` и
  различаваше грешка от вход с Google по белега `google_oauth_pending`; без Google всяка грешка в
  адреса е от линк от имейл).
- Грешките при вход/регистрация/парола минават през
  `useSupabaseStorage.translateSupabaseError(msg)` (англ. → бълг.); грешките при
  качване — през `translateStorageError` в `supabaseStorage.js`.
- Регистрациите в проекта са затворени (Supabase → Authentication → Sign In / Providers → „Allow new users to sign up“
  изключено, 2026-12-03): отказът `422 signup_disabled` („Signups not allowed for this instance“) се превежда в подробно
  съобщение `SIGNUPS_CLOSED_MESSAGE` (какво да направи потребителят и как собственикът отваря регистрациите за кратко);
  в `App.jsx` грешката на панела „Облак“ е с `whitespace-pre-line`. „Confirm email“ е изключено.

### 7.6 `supabaseStorage.js`

- Bucket `finances-backup`. Път на файла: `"<user.id>/<fileName>"`.
- Име: `Finances_Backup[_<профил>_<последни 4 от profileId>]_DD.MM.YYYY.json`. Името на
  профила се транслитерира и остават само безопасни знаци (Supabase приема само ASCII, а
  `/` би създал подпапка — одит 2026-10, 3-06); старите имена (само транслитерация) се
  търсят и чистят също.
- **Датирани копия:** по едно на ден (днешното се презаписва), пазят се последните
  `BACKUPS_TO_KEEP = 14`; по-старите се трият едва след успешно качване на новото
  (7-01).
- `listBackupsFromSupabase(profileName, profileId)` — копията на профила **по име**
  при всеки `profileId` (на ново устройство или при пресъздаден профил id-то е друго —
  3-01), най-новото първо: `[{ fileName, updatedAt, size, isSameProfile }]`.
  `downloadBackupFileFromSupabase(fileName)` — изтегля избраното.
- Грешка „няма връзка“ носи белег `network` — авто-качването я пропуска тихо (3-10).

### 7.7 (премахнат) `legacyGoogle.js`

Файлът беше преходът след премахването на Google Drive (2026-12-03): чистеше записите на Drive в localStorage/sessionStorage при
всяко стартиране и прекратяваше на устройството Supabase сесия от вход през Google (`isGoogleSession`). **Премахнат на 2026-12-04**
(решение на потребителя: няма устройства с Google Drive или вход през Google; Google провайдърът в Supabase е изключен).
`useSupabaseStorage` вече брои за вход в Облака всяка Supabase сесия (`session?.user`). Ако някога се появи устройство със стара Google
сесия, то ще изглежда вписано в Облака с Google акаунта (копията отиват в неговата папка, не в папката на имейл акаунта) — изход от
приложението и вход с имейл го оправят; данни не се губят.

### 7.8 (премахнат) `crossServiceSwitch.js`

Маркерът за очаквано превключване Drive↔Облак е премахнат заедно с Drive (2026-12-03). Съобщението
„Връзката с Облака беше прекъсната“ се пази само от `selfDisconnectUntilRef` (собствен изход).

### 7.9 `excel.js`

- `exportToExcel(...)` (ExcelJS) — по лист за всяка година, ред „ОБЩО ЗА МЕСЕЦА“,
  таблица „БАЛАНС“, отделен лист с пълна история. `saveWorkbook` сваля Blob.
- `importFromExcel(file)` (SheetJS) — чете листа „История на транзакциите“ (първият
  ред — заглавен). Всеки ред се проверява: категория, сума — число ≠ 0 (минус — разход;
  точка или запетая), дата — ДД/ММ/ГГГГ, ДД.ММ.ГГГГ, ДД-ММ-ГГГГ, ГГГГ-ММ-ДД или Excel
  дата (смятана в UTC — 5-18), която съществува. Връща
  `{ transactions, invalidRows: [{ row, reasons }] }`; при поне един невалиден ред
  нищо не се зарежда (одит 2026-10, 5-2, 5-3, 5-4). Импортът в `ImportExportModal`
  **замества** транзакциите само на отворения профил.
- Формулите (СУМА, ОБЩО, БАЛАНС) се записват с кеширан резултат, смятан в JS в реда на клетките
  (`applyFormulaCell(..., result)`) — одит 2026-10, 5-21.
- `exportMonthlyStatsToExcel` без нито един лист (няма завършени месеци) не сваля файл, а хвърля
  грешка с `noCompletedMonths: true`; `MonthlyStats.jsx` я показва като обикновено съобщение,
  без „Грешка при създаване“ (5-22).
- Сумите по клетките идват от `buildMonthSums` (§7.15) — едно обхождане на транзакциите в
  началото на `exportToExcel` и `exportMonthlyStatsToExcel` (одит 2026-10, 5-20).
- Грешка при създаване на файла отхвърля промиса (`runAsync`) — прозорецът показва
  съобщение, вместо да чака вечно (5-5).
- Дубликатите при „Импортирай/Копирай от друг профил“ вече не са в `excel.js`: мъртвата `findDuplicates` (никога не се викаше, сравняваше и описанието) е премахната — виж §7.17 (одит 2026-10, 5-16, Д-19).
- `exportMonthlyStatsToExcel(transactions, rollingMonths, profileName)` — обвит в
  `setTimeout`, за да не блокира UI при много данни.

### 7.10 (премахнат) `authSession.js`

`isGoogleSession` беше преместена в `legacyGoogle.js` (§7.7) на 2026-12-03 и е премахната заедно с него на 2026-12-04.

### 7.11 `categoryMatch.js`

- `linkCategories(existing, incoming)` → `{ added, resolve }` — свързва входящи
  категории (импорт от Excel, „Обедини“, „Копирай от друг профил“) със съществуващите
  без значение на главни/малки букви; съществуващото изписване печели (1А-16).
- `applyCategorySpelling(transactions, resolvers)`, `mergeCategoryLists`,
  `sameCategory(a, b)` (ползва се и от „Месечна проверка“), `categoryKey(c)` — същото равенство като
  ключ за `Map` (ползва я `duplicates.js`, §7.17).

### 7.12 `historyNote.js`

- `getFirstMonth(transactions)`, `formatFirstMonth` — месецът на най-старата
  транзакция, за бележката „данните започват от …“ в „Месечна статистика“ и в Excel,
  когато периодът за осредняване започва преди нея (5-10).

### 7.13 `restoreDiff.js`

- Какво ще изчезне или ще се промени при „Замести“ — за прозореца
  `RestoreLossModal` (одит 2026-10, 3-16; записът не зависи от него):
  `diffTransactions` (по id, после по съдържание, после „Вероятно променена“ в един ден
  с един тип и категория), `diffRecords` (повтарящи се, филтри, правила — по id, после
  по ключ), `diffCategories`, `diffBudgets` (без периода), `diffCurrency`,
  `hasRestoreLoss`.

### 7.14 `storageInfo.js`

- `requestPersistentStorage()` — иска от браузъра данните да не се трият сами при
  недостиг на място; `getStorageUsage()` → `{ usage, quota, ratio }`; `formatBytes`;
  `STORAGE_WARN_RATIO = 0.8` — над него панелът „Данни“ предупреждава (Б2а).

### 7.15 `monthSums.js`

- `buildMonthSums(transactions)` — едно обхождане; връща `category(type, category, year, month)`
  и `total(type, year, month)` — готови суми (0, ако няма транзакции). Сумите се събират в реда
  на транзакциите, от 0 — същите числа като при филтриране и събиране за всяка клетка.
- `rollingAverage(sums, type, category, targetYear, targetMonth, rollingMonths)` — средната
  месечна сума за периода; `category = null` — за целия тип. Ползват я `exportToExcel`,
  `exportMonthlyStatsToExcel` и `MonthlyStats.jsx` (одит 2026-10, 5-20).

### 7.16 `fileName.js`

- `sanitizeFileName(name, maxLength = 60)` — забранените знаци `/ \ : * ? " < > |` стават „-“,
  контролните — интервал; повторените интервали се събират; интервалите и точките в двата
  края се махат; дължина до 60 знака (без да се късат емоджита).
- `profileFileSuffix(profileName)` → `"_<име>"` или `""` (няма име или не остава нищо) — ползват я
  `exportToExcel`, `exportMonthlyStatsToExcel`, `exportBackup` и аварийното копие на
  `ErrorBoundary` (одит 2026-10, 5-24).


### 7.17 `duplicates.js`

- `splitDuplicates(existing, incoming)` → `{ duplicates, unique }` (редът на входящите се пази) —
  общата проверка на `MergeProfileModal` и `CopyTransactionsModal`. Входяща транзакция е дубликат, ако
  има съществуваща със същата дата, тип и категория (без значение на главни/малки букви — `categoryKey`
  от §7.11) и сума с разлика под 0.01; описанието не се сравнява.
- Съществуващите се групират в `Map` по `дата|тип|категория`, а всяка входяща се сравнява само със
  сумите в своята група — преди проверката беше `existing.some(...)` за всяка входяща, и то два пъти
  (квадратична). Измерено в приложението (10 000 съществуващи, 5 000 входящи, 100 дубликата):
  „Копирай“ 3 053 ms → 86 ms, „Импортирай“ 137 ms; резултатът е идентичен със старата проверка (300
  случайни серии с гранични случаи — главни/малки букви, суми ±0.01, текстови и липсващи полета).
- Две еднакви входящи транзакции в един ден (2 кафета по 2.50) са и двете дубликат на една
  съществуваща — по дизайн; потребителят може да ги избере ръчно.

---

### 7.18 `money.js`

- `roundCents(value)` — закръгляне до цента: маха двоичния шум на плаващата запетая (`(x * 100).toPrecision(15)`), половинките се закръгляват нагоре по абсолютна стойност (1,005 → 1,01; −2,675 → −2,68), резултатът никога не е `-0`; нечисло (`NaN`, `∞`) се връща непроменено. Ползват я `getSummary`, `SummaryCards`, `useCurrency.convert`, `PendingRecurringModal`, `RecurringModal` (одит 2026-10, 4-08, 1А-14).


## 8. Компоненти (`src/components/`)

`App.jsx` (≈3600 реда към 2026-12-03) е единственият контейнер. Държи цялото модално състояние и
логиката по възстановяване. Останалите компоненти са презентационни + локален
state.

| Компонент | Роля | Има собствено потвърждение? |
|---|---|---|
| `TransactionForm` | Форма за добавяне/редактиране; смяна на валута; препратка към профилите | — |
| `SummaryCards` | Три карти (Приходи/Разходи/Баланс) + панел с бюджетни предупреждения | — |
| `FilterBar` | Панел „Филтриране“ — период, категории, търсене, запазени филтри | — |
| `TransactionList` | История: тип-филтър, сортиране, странициране по 50 | **Да** — изтриване на транзакция |
| `CategoryManager` | Управление на категории по профил | **Да** — изтриване (запази „Без категория“ / изтрий транзакциите) |
| `BudgetModal` | Общ лимит + лимити по категории + период | — |
| `RecurringModal` | CRUD на повтарящи се транзакции | **Да** — изтриване на запис |
| `PendingRecurringModal` | Избор кои чакащи транзакции да се добавят; въвеждане на променлива сума | — |
| `MonthlyChecksModal` | „Месечна проверка“: правилата и „Провери сега“ (§6.8) | **Да** — изтриване на правило |
| `MonthlyCheckResults` | Резултатите на „Месечна проверка“ за месец, „Не очаквам“ (§6.8) | — |
| `MonthlyCheckPrompt` | Автоматичният прозорец „Проверка за <месец>“ при отваряне (§6.8) | — |
| `ProfileModal` | Превключване/създаване/преименуване/изтриване на профил; вход към Merge/Copy | **Да** — изтриване на профил |
| `MergeProfileModal` | Импорт на транзакции от резервно копие на друг профил (филтри, дубликати) | — |
| `CopyTransactionsModal` | Копиране на транзакции директно от друг локален профил | — |
| `MonthlyStats` | Средна месечна сума по категория за X завършени месеца + Excel експорт | — |
| `ChartsModal` | 4 режима: Общо, Rolling avg (Общо/По категории), По категории, Pie chart; по категории — превключвател „Разходи / Приходи“ и до 10 линии + „Останалите N категории“ (§15) | — |
| `ImportExportModal` | Импорт/експорт Excel (`mode = "import" | "export"`) | Потвърждение при импорт (замества транзакциите на отворения профил) |
| `RestoreLossModal` | „Ще бъдат изтрити или променени данни“ преди „Замести“ при възстановяване (§10.4) | **Да** — „Изтрий и възстанови“ / „Обедини вместо това“ / „Назад“ |
| `CloudNotConfiguredNotice` | В панела „Данни“ вместо „Облак“, когато липсват настройките за връзка (`.env`) — §3, §7.4 | Не — само информационно поле с `select-all` текст за човека, който поддържа приложението |
| `ErrorBoundary` | Аварийният екран „Нещо се обърка“ при грешка по време на рендер: „Презареди“ и „Свали резервно копие“ направо от базата (одит 2026-10, 7-07) | — |
| `DateInput` | Поле за дата, разделено на ДД/ММ/ГГГГ с авто-фокус | — |
| `Modal` | Общата рамка на всички прозорци — и тези в `App.jsx` (фон, карта, скрол, фокус, Escape) — виж по-долу | — |
| `UserGuideModal` | Ръководство за потребителя (19 разгъваеми секции; Облакът — секция 19; „Месечна проверка“ — секция 10) | — |

Общ визуален шаблон за модал: `fixed inset-0 bg-black/40 … z-50`, карта
`bg-blue-50 rounded-2xl shadow-xl max-w-sm`, ограничена височина (`max-h-[90dvh]` и
скрол — одит 2026-10, 6-02, 6-03, 6-05, 6-04).

Рамката е общият компонент [`Modal`](src/components/Modal.jsx) (одит 2026-10, В4-1): `<Modal
onClose={…} z="z-50" className="…карта…">` рисува фона и картата; `className` е видът на картата
(ширина, цвят, `max-h-[…dvh]`, скрол), `z` — слоят. Модалът: (1) заключва скрола на страницата, докато
е отворен (`document.body.style.overflow = "hidden"`, общ брояч при два прозореца един върху друг;
`.fixed.inset-0 .overflow-y-auto { overscroll-behavior: contain }` в `index.css`); (2) слага
`role="dialog" aria-modal="true"` и `aria-labelledby` към първия `<h2>` (или `label`); (3) при
отваряне фокусът отива на самата карта (не на поле — да не изскача клавиатурата), Tab и Shift+Tab
въртят само вътре, при затваряне фокусът се връща на елемента отпреди; (4) `Escape` вика `onClose` —
само за най-горния прозорец; без `onClose` не прави нищо (идва запис, четене, задължителен избор на
профил); ако обработчикът на полето вече е извикал `preventDefault()` (Escape в „Нов профил“/„Ново име“
в `ProfileModal`), прозорецът не се затваря. (5) „Назад“ (Android, жест на iPhone, бутонът на браузъра) затваря най-горния прозорец: всеки отворен прозорец добавя запис в историята (`history.pushState({ modalDepth })`, адресът не се променя); „Назад“ го маха и вика `onClose`; при затваряне с бутон или Escape записът се маха тихо с `history.go(-N)` (един път за всички затворени едновременно; `popstate` от него се прескача, `ignorePops`; след прескочения `popstate` историята се привежда в ред с `reconcile` след 100 ms — ако друг прозорец се е отворил, докато връщането още е пътувало (напр. „Повтарящи се“ → „Затвори“ → „Чакащи“), то е изтрило и неговия запис — Р-01). Прозорец без `onClose` (идва запис; задължителният избор на профил при 0 профила) пази записа — „Назад“ не прави нищо, а записът се връща на мястото си (`reconcile`). След презареждане с отворен прозорец белегът на текущия запис се маха при зареждане. Фонът не затваря прозореца. Escape прави същото като
„Затвори“/„Откажи“/„Назад“ на съответния прозорец (при `PendingRecurringModal` — „Затвори“ = отлагане).
Списъкът с отворените прозорци (стекът, по който Escape и „Назад“ реагират само на горния) е в `src/utils/modalStack.js` (`hasOpenModal()` — вж. „Обнови“ в §11). **На телефон** (`@media (pointer: coarse)` в `src/index.css`, одит 2026-10, В4-5, 6-18б): полетата (`input`, `select`, `textarea`, без отметки/радио/файл) са на 16 px — под това iOS Safari приближава страницата при фокус; класът `icon-btn` (иконен бутон: ✕ в заглавията на прозорците, молив/кошче/превключвател в списъците, „×“ на банерите и тостовете) е поне 40×40 px; `hit-area` увеличава само зоната за докосване на малките ✕ в „чиповете“ и в търсенето (псевдоелемент, външният вид не се променя); `touch-btn` е поне 40 px височина за малките текстови бутони („Да, изтрий“/„Не, откажи“ в историята, профилите, повтарящите се и „Месечна проверка“, бутоните в прозореца за изтриване на категория, „Зареди“ при запазените филтри, „Опитай пак“, „Не очаквам за…“; беше ~28 px). На десктоп нищо от това не се прилага. Иконните бутони имат `aria-label` („Затвори“, „Откажи“, „Запази“, „Редактирай“, „Изтрий“, „Премахни …“). Текстовите полета в ред с бутони са `flex-1 min-w-0` — иначе 16 px шрифтът ги прави по-широки от прозореца. Всички прозорци на приложението — и тези в `App.jsx` — минават през `Modal` (`z` е `z-50`, `z-[100]`, `z-[110]` или `z-[115]`). Екранът „Възстановяване…“ е `role="alertdialog"` с `busy` (`aria-busy`) и без `onClose`. Слоеве (`z-index`): прозорци `z-50`;
съобщения на Облака, тостове и прозорците за състояние `z-[100]`; общият
прозорец за потвърждение (`confirmDialog`) `z-[110]`; екранът „Възстановяване…“
`z-[115]`; стекът от банери горе (грешка при запис, втори раздел, нова
версия) `z-[121]` — страницата и прозорците започват под него (6-01).

---

## 9. Облачна синхронизация

### 9.1 Облакът — единствената облачна услуга

До 2026-12-03 имаше и Google Drive (вход през Google с OAuth в същия Supabase Auth), а двете услуги
не можеха да са свързани едновременно (`showCrossServiceWarning`, `crossServiceSwitch.js`). Drive е
премахнат; остава само Облакът — вход с **имейл/парола**. (До 2026-12-04 сесия от вход през Google, останала на
устройство от Drive, не се броеше за вход в Облака — проверката е махната, §7.7.)

`useSupabaseStorage` пази `selfDisconnectUntilRef` (5 s) за собствен изход и тогава не показва
„Връзката с Облака беше прекъсната“.

Структурите в `App.jsx`, които са „по услуга“ (`autoUploadPausedRef`, `uploadQueueRef`,
`UPLOAD_COUNTS_KEYS`, `UNSYNCED_KEYS` … и параметърът `service` на `autoUploadWithGuard`,
`existingCopyDialog`, `restoreFromCloud`), са останали с един ключ — `supabase`. Не са опростени
нарочно: през тях минават поправките на Р-02 и Р-03, а опростяването не дава нищо видимо
(`docs/audit/AUDIT_STATUS.md`, „не се добавят“).

### 9.2 Режими на автоматично качване

За Облака (`autoSync`): `"off"` | `"onChange"` | `"daily"`. Пази се в
`localStorage` (`supabase_storage_settings` като JSON `{ autoSync }`).
По подразбиране е `"off"` (виж §9.2.1).

Ефектът в `App.jsx` чака всички `isLoaded` флагове
(§4) и следят снапшот от `[transactions, expenseCategories, incomeCategories,
savedFilters, profiles, recurringItems, budgets, currency, rate, monthlyChecks]` —
всичко, което влиза в копието (одит 2026-10, 3-09).

- **`onChange`:** промяната се отбелязва за профила в
  `*_unsynced_change_at` **преди** проверките за връзка (3-08). След 1,5 s копието
  (`buildBackupData()`) се качва във файла на **всеки** профил с некачени промени,
  отвореният — първи (3-08б). Белегът се маха след успешно качване, само ако копието е
  прочетено след последната промяна. Некачените промени се качват при връщане на
  интернета (`onlineCount`), при свързване или при следващото отваряне.
- **`daily`:** `shouldRunDaily()` сравнява `*_daily_backup_last` с днешната дата **по
  местно време** (`getLocalDateKey`, не по UTC — 3-13); при нов ден в отворено
  приложение се проверява наново (`pendingCheckDay`).
- **Пропуска се, ако:** не всичко е заредено; тече възстановяване (`pendingBackup`);
  услугата не е свързана; няма транзакции и профилите са ≤ 1; липсва име на активния
  профил; няма интернет (`navigator.onLine === false` — без опит и без прозорец за
  грешка, 3-10).
- **Пазачи (`autoUploadWithGuard`):**
  - първо качване от устройството (няма дата на последно качване, брой транзакции от
    пазача и отговор „Възстанови“) и в облака вече има копие на профила → не качва, а
    пита: „Възстанови“ / „Качи все пак“ / „Не качвай“ (3-04). Въпросът е за **всеки**
    профил от целите, който има копие — един след друг, със „(1 от 2)“… в заглавието;
    качва се чак след „Качи все пак“ на последния, а „Не качвай“/„Възстанови“ на който и
    да е не качва нищо. Когато профилът от въпроса не е отвореният, бутонът е „Възстанови
    „Име““: `restoreFromCloud(service, profile)` търси и сваля копието на него, после го
    отваря (`switchProfile`) заедно с първия прозорец на възстановяването, в който има
    бележка „ℹ️ Сменен е отвореният профил“ (`restoreSwitchNote`; „Замести“ по
    подразбиране е за него — `beginRestore(…, { focusProfileId })`). При грешка в търсенето
    или свалянето профилът не се сменя. „Отговорено“ (`*_existing_copy_answered`) се
    записва чак в `finalizeRestore` за същата услуга (`existingCopyRestoreRef`); дотогава
    авто-качването към нея чака, а при „Откажи“ въпросът идва пак при следващото
    отваряне (Р-02);
  - профил след „Изтрий всички данни“ с по-малко транзакции от преди изтриването
    (`*_deleted_all_profiles`) или рязък спад спрямо последното качване
    (`*_last_upload_counts`: до 0 или с над 50% при поне 10 преди) → „Автоматичното
    качване е спряно“ с „Качи“ / „Не качвай“ (7-01, 3-03);
  - „Не качвай“ (`autoUploadPausedRef`) спира **въпроса**, не качването изобщо: до следващото
    отваряне на приложението или до успешно качване въпросът не се задава пак, а докато пазачът е
    задействан, нищо не се качва. При първо качване от устройството това значи „нищо до следващото
    отваряне“ (условието не отпада само). При „Изтрий всички данни“ и рязък спад — щом условието
    отпадне (профилът стигне бройката отпреди изтриването или спадът вече не е до 0 / над 50%),
    авто-качването качва само, без въпрос: мярката е броят транзакции (решение 7-01). Пример: „Тест“
    с 4 транзакции → „Изтрий всички данни“ → „Не качвай“ → 1-ва, 2-ра и 3-та нова не се качват → при
    4-тата копието се качва (заменя само днешното; по-старите дни остават). Проверено от потребителя
    на телефон 2026-12-03 (т. 16 в `docs/audit/ПРОВЕРКА_НА_ТЕЛЕФОН.md`).
- Качванията към една услуга вървят едно след друго (`runInUploadQueue`, увиснало
  качване не спира следващите повече от 60 s); поискано междувременно по-ново качване
  пропуска остатъка от старото (3-07).
- След възстановяване авто-качването не качва само: при „При всяка промяна“ се пита
  „Да кача ли възстановените данни?“ (§10.4).
- Облакът пази по 14 датирани копия на профил (§7.6), затова лошо
  качване не изтрива по-старите копия.

### 9.2.1 Напомняне при свързване, ако авто-качването е изключено

Проблем: по подразбиране `autoSync` е `"off"` и за двете услуги (§9.2) — само
свързването само по себе си не включва автоматично качване. Първоначално това
беше отбелязано с надпис в панела, но лесно се пропускаше, затова е заменено с
модален прозорец, който изисква изрично затваряне.

Ново състояние в `App.jsx`:

```js
const [autoUploadNotice, setAutoUploadNotice] = useState(null); // 'supabase' | null
```

Рендерира се модал в стила на `confirmDialog` (§13), но само с бутон „Разбрах“
(без „Откажи“) — показва се веднага след **реално** свързване, не и при обикновено
презареждане на страница с вече активна сесия: вход/регистрация (`connectWithEmail`) и
„Активирай резервно копие в Облака“ (`enable`) стават без пренасочване, в рамките на същия
рендер цикъл. `useRef` (`prevSupabaseEnabledRef`) пази предишната стойност на `supabaseEnabled`;
ефект сравнява стар/нов `enabled` при всяка промяна и показва `autoUploadNotice = "supabase"` само
при истински преход `false → true` (не и при mount с вече `enabled: true` от localStorage), ако
`autoSync` е `"off"`.

Прозорецът е озаглавен „Свързано с Облака“ с текст „Още една стъпка“. (До 2026-12-03 имаше и
вариант за Google Drive с белег `pending_auto_upload_notice_drive` в sessionStorage — премахнат.)

### 9.3 Ръчни действия

- `handleSupabaseUpload` → `buildBackupData()` → през
  `manualUploadWithGuard`: при първо качване от устройството и съществуващо копие в
  облака — „Възстанови“ / „Качи все пак“; при „Изтрий всички данни“ или рязък спад —
  потвърждение (същите пазачи като в §9.2). При успех се обновява датата на последно
  качване. Ако данните на устройството не могат да се прочетат — съобщение, нищо не се
  качва.
- „Възстанови от облака“ → списък с копията на профила (по име): едно —
  направо, повече — избор по дата и размер (`cloudBackupChoices`). Избраното се
  изтегля и минава през **същото начало като файла** — `beginRestore` →
  `validateAndMigrateBackup` → `normalizeBackupProfileIds` (одит 2026-10, 2А-06).

---

## 10. Резервни копия и възстановяване

### 10.1 Локални

- „Свали резервно копие“ → `handleBackupExport` → `buildBackupData()` →
  `exportBackup()`. Записва `last_local_backup_date`. Ако базата не може да се прочете,
  се предлага копие само на отворения профил от паметта (`offerActiveProfileBackup`,
  с `onlyProfile: true`; не нулира напомнянето за копие — одит 2026-10, 7-02).
- „Възстанови от файл“ → скрит `<input type="file" accept=".json">` →
  `handleBackupFileSelect` → `importBackup` → `beginRestore`.

### 10.2 `buildBackupData()` (в `App.jsx`)

Чете всички store-ове от копието през `runTx` (`BACKUP_STORES`: категории,
транзакции, филтри, повтарящи се, валути, бюджети, правила) за **всички** профили.
За активния профил категориите, валутата, бюджетите и транзакциите се вземат от паметта
(там са и още незаписаните промени) само ако са заредени за него; докато профилът се
зарежда — от базата (2А-12). Грешка при четене → `BACKUP_READ_ERROR` и копие **не** се
прави (никакво тихо непълно копие — 7-02). Връща обект version `1.7` (виж §5.3;
правилата на „Месечна проверка“ — §6.8).

### 10.3 `normalizeBackupProfileIds(data)`

Ако профил от копието има различен `id`, но същото име (case-insensitive) като
локален профил → пренасочва всички `profileId`-та (транзакции, филтри, повтарящи
се, правила, `profileCategories`, `profileCurrencies`, `profileBudgets`,
`activeProfileId`) към локалния `id`. Не се свързва по име, ако профилът съвпада по
id, ако id-то на локалния е на друг профил в копието или друг профил вече е свързан с
него — тогава несвързаният остава нов и получава „Име (2)“ (2А-14). Връща
`{ data, remappedIds }`; `remappedIds` се ползва за допълнителното предупреждение
„сигурен ли си, че е същият човек“.

### 10.4 Поток на възстановяване

1. `beginRestore(rawData, source)` — обща за файл и Облака:
   `validateAndMigrateBackup` → `normalizeBackupProfileIds`. Профил, който го има и на
   устройството, пази **локалното** име и дата на създаване (2А-13, 2Б-03). Профилите
   се делят на **съвпадащи** (по id) и **нови**. Състоянието (вкл. `pendingBackup`,
   който спира auto-sync) се задава чак след успешното четене (2А-05).
2. Ако има съвпадащи → `showConflictModal`: за всеки — `backup` (замести) / `local`
   (запази локалните) / `merge` (обедини). По подразбиране `backup` е избрано само за
   отворения профил, за другите — `local` (копието може да е по-старо за тях — 3-16).
3. `showRestoreConfirm` → „Потвърди“ (`handleRestoreConfirmClick`):
   `buildRestoreLossReport` сравнява всеки профил със „Замести“ с устройството
   (`utils/restoreDiff.js`); ако нещо ще изчезне или ще се промени →
   `RestoreLossModal`: „Изтрий и възстанови“ / „Обедини вместо това“ (профилите със
   загуби минават на `merge`) / „Назад“.
4. **Първо всички въпроси, после един запис** (`askRestoreQuestions`, 2А-08): за
   всеки профил с `merge` се търсят вероятни дубликати (дата + категория + тип + сума,
   разлика < 0.01; общата `splitDuplicates` — категорията без значение на главни/малки
   букви, 1А-16б) → `showRestoreDuplicates` (отговорът само се запомня); после
   въпросът за новите профили (`showAddNewProfilesConfirm`). „Откажи“ на който и да е
   въпрос спира **цялото** възстановяване и нищо не е записано.
5. `applyRestore` записва всичко наведнъж: `backup` →
   `replaceAllTransactions(копието)`; `merge` → локалните + избраните от копието;
   `finishRestoreForProfile` — категории (+ категориите на транзакциите и
   повтарящите се от копието; списъкът се изчислява преди записа — `restoredCategoryLists`, а
   транзакциите, повтарящите се и запазените филтри от копието приемат изписването от него —
   `categorySpeller`: „наем“ при списък „Наем“ се записва като „Наем“, 1А-16б; данните на
   устройството не се пипат; прозорецът с разликите сравнява със същото изписване), валута и бюджети (само при `backup` и само ако копието
   ги има за профила — 2А-02), филтри, повтарящи се (при `merge` — без дубликати по id
   и съдържание, по-късната дата на последно добавяне — 1А-07, 2А-17), правила (§6.8);
   `withFreeIds` дава нов id на запис, чийто id е на друг профил (2А-04); после новите
   профили (`restoreNewProfiles`).
6. Всяка стъпка минава през `runRestoreStep`: екранът е блокиран
   (`restoreInProgress`, „Възстановяване…“), второ натискане и второ възстановяване не
   правят нищо, чакащите повтарящи се изчакват (2Б-01, 2А-10, 2А-11, 2А-19). Провален
   запис спира възстановяването (`ensureSaved`) и `failRestore` казва кои профили са
   приложени и кой — частично (2А-01).
7. `finalizeRestore` → `showRestoreDone`: обобщение за **всички** профили (възстановен
   / обединен / запазен локално / пропуснат), включително при нови профили (2А-07);
   филтърът се изчиства само ако данните на отворения профил са сменени (2Б-04). При
   „При всяка промяна“ след затварянето се пита „Да кача ли възстановените данни?“ —
   „Не качвай“ спира авто-качването до следващото отваряне (2А-09). „Качи“ качва копието
   във файла на отворения профил, на всеки друг профил, който възстановяването е сменило
   („Замести“, „Обедини“, нов — `restoreChangedRef`, 3-08в), и на профилите с некачени
   промени отпреди възстановяването (`restoreUnsyncedRef`, 3-08б); въпросът ги изброява.
   Белезите им (`*_unsynced_change_at`) остават в localStorage до отговора: от края на
   възстановяването до отговора авто-качването към услугата не качва
   (`restoreAskPendingRef`); „Качи“ — успешното качване маха белега, провалено (без интернет,
   изтекла връзка) отбелязва профила (`markUnsynced`) и той се качва сам, когато стане
   възможно; „Не качвай“ (и Escape/„Назад“) маха белезите отпреди възстановяването
   (`dropUnsynced`). Затворено приложение преди отговора не ги губи — при следващото
   отваряне се качват като всички некачени промени (Р-03).

Рефове за оркестрация: `pendingNewProfilesRef`, `completedRestoreProfilesRef`,
`restoreCurrentProfileRef`, `restoreMergePlanRef`, `restoreBusyRef`,
`restoreUploadAskRef`, `restoreUnsyncedRef`, `restoreAskPendingRef`, `restoreChangedRef`, `supabaseSnapshotRef`, `backupFileRef`.

### 10.5 Напомняне за резервно копие

Ефект в `App.jsx`: при наличие на транзакции и категории проверява
`backup_reminder_interval`:

- `off` → нищо.
- Първо пускане (няма `last_backup_reminder_date`) → само записва „сега“, не
  показва.
- `weekly` → ≥ 7 дни; `monthly` → различен месец/година; `quarterly` → ≥ 3 месеца.
- При задействане → записва новата дата и след 500 ms отваря `showWeeklyBackup`
  (предлага сваляне на локално копие).

---

## 11. PWA и обновяване на версията

- `vite-plugin-pwa` генерира `sw.js` + `workbox-*.js` (`generateSW`).
- В `App.jsx`: `registerSW({ immediate: true, onNeedRefresh, onRegisteredSW })`
  от `virtual:pwa-register`.
  - `onNeedRefresh` → `showUpdateAvailable` (синя лента най-горе с бутон „Обнови“; ✕ я скрива) и
    `updateReady` (остава вярно до обновяването): докато е вярно, най-горе в панела „Данни“ стои ред
    „🔄 Налична е нова версия — Обнови“, а до заглавието „Данни“ — бележка „нова версия“, когато панелът
    е свит (одит 2026-10, В4-4, 6-12).
  - „Обнови“ (лентата и редът в „Данни“) → `applyUpdate()`: ако има отворен прозорец (`hasOpenModal()`
    от `src/utils/modalStack.js` — общият стек на `Modal`, в него са и „Възстановяване…“/„Генериране…“)
    или главната форма е недовършена (`formDirtyRef`, който `TransactionForm` пълни през `onDirtyChange`:
    избрана категория, сума, описание или отворена редакция), пита през `confirmDialog` „Страницата ще се
    презареди — незавършеното ще се загуби.“ („Обнови въпреки това“ / „Откажи“); иначе директно
    `updateSWRef.current(true)` — активира новия SW и презарежда. Ако друг `confirmDialog` вече чака
    отговор, натискането не го заменя.
  - `onRegisteredSW` → на всеки час `registration.update()`.
- Иконите (`/icon-192.png`, `/icon-512.png`, `/icon-maskable-512.png`, `/apple-touch-icon.png` — 180×180
  за „Добави към началния екран“ на iPhone, `/favicon.png`) са в `public/`; `index.html` ги сочи с
  `<link rel="icon" type="image/png">`, `<link rel="apple-touch-icon">` и `<meta name="theme-color">`.

---

## 12. Устойчивост и защита от загуба на данни

- **Многотабова защита**: `navigator.locks.request("finance_app_open_tab",
  { ifAvailable: true }, …)`. Ако lock-ът не се вземе → `multiTabWarning`
  (оранжева лента). Причина: два отворени копия на приложението си презаписват
  промените (последният записал печели).
- **`db.onblocked`** → `alert` при отворен таб със стара версия на схемата.
- **Провал при запис** → `reportDBError()` → `dbWriteError` (червена лента с
  инструкция да се свали копие и да се презареди; при липса на място — „Няма място на
  устройството“). Всички hooks викат `reportDBError` при провал (одит 2026-10, 1А-04).
- **Зареждане за правилния профил** — `loadedForProfileRef` (транзакции, категории,
  валута, бюджети) и профилът, пазен със списъка (правила), пазят срещу запис на
  данните на един профил под друг при бърза смяна (1А-01); `lastFilterLoadedForRef` —
  същото за последния филтър.
- **Последните промени при затваряне** — `useTransactions` записва чакащото веднага
  при скриване на таба/`pagehide` и пази снимка в localStorage, която се записва при
  следващото зареждане (§6.2, 1А-08).
- **Постоянно хранилище** — при старт `requestPersistentStorage()` иска браузърът да
  не трие данните сам; заетото място се вижда в панела „Данни“ (Б2а).
- **Аварийният екран** (`ErrorBoundary`) — при грешка по време на рендер вместо бял
  екран: „Презареди“ и „Свали резервно копие“ направо от базата (7-07).

---

## 13. Механизъм за изрични потвърждения в раздел „Данни“

### 13.1 Мотивация

Досега редица чувствителни действия в панела „Данни“ се изпълняваха веднага, само
с последващо уведомление. Добавен е **общ прозорец за изрично потвърждение**, който
задържа действието, докато потребителят не натисне бутона за потвърждение.

### 13.2 Реализация (`App.jsx`)

Ново състояние:

```js
const [confirmDialog, setConfirmDialog] = useState(null);
// форма: { title, message, confirmLabel, tone: "danger" | "warning", onConfirm }
```

Рендер (близо до другите модали, `z-[110]`, над всичко останало):

- Карта в стандартния стил; кутия с текста — червена при `tone: "danger"`,
  оранжева при `tone: "warning"`.
- Бутон за потвърждение: първо `setConfirmDialog(null)`, после `onConfirm?.()`
  (диалогът се затваря веднага, действието се изпълнява след това).
- Бутон „Откажи“ → `setConfirmDialog(null)`, без страничен ефект.

За радио-бутоните: тъй като `checked` е контролирано от React state, а state-ът се
сменя чак в `onConfirm`, при отказ радиото визуално се връща на старата стойност
без допълнителен код.

### 13.3 Обхванати точки

| Действие | Тригер в кода | `tone` | Ефект при потвърждение |
|---|---|---|---|
| „Деактивирай резервно копие“ (Облак) | бутон, `onClick` | `warning` | `supabaseDisable` (`useSupabaseStorage.disable`) |
| „Изход от облака“ | бутон, `onClick` | `danger` | `supabaseDisconnect` (`useSupabaseStorage.disconnectSupabase`) |
| „Напомняне за резервно копие“ — смяна на интервала | радио, `onChange` | `warning` | `localStorage["backup_reminder_interval"] = value` + `setBackupReminderInterval(value)` |
| „Автоматично качване“ (Облак) — всяка смяна | радио, `onChange` | `warning` | `supabaseToggleAutoSync(value)` |

„Изключи Google Drive“, „Автоматично качване (Google Drive)“ и предупреждението при свързване на
другата услуга (`showCrossServiceWarning`) са премахнати заедно с Drive (2026-12-03).

### 13.4 Умишлено НЕ са с потвърждение

- „Активирай резервно копие в Облака“ и бутоните „Влез в облака“, „Регистрирай се“ —
  не са разрушителни (не губят данни).

### 13.5 Вече съществуващи потвърждения (за пълнота)

Изрично потвърждение имаше и преди на: изтриване на транзакция
(`TransactionList`), на категория (`CategoryManager`), на профил (`ProfileModal`),
на повтаряща се транзакция (`RecurringModal`); „Изтрий всички данни“
(`showDeleteAll`; „Да, изтрий всичко“ чака записа — при провал остава „Опитай пак“/„Затвори“, белегът
`*_deleted_all_profiles` се слага чак след успех, 7-09б); всички стъпки на възстановяване (`showConflictModal`,
`showRestoreConfirm`, `showRestoreDuplicates`, `showAddNewProfilesConfirm`);
предупреждение при
импорт от Excel (замества всичко).

---

## 14. Известни ограничения и съзнателно приети решения

### 14.1 Технически дълг

- `npm run lint` показва **27 проблема (23 грешки, 4 предупреждения)** към
  2026-12-03 (в началото на одита — 40; след одита — 31; с Google Drive отпаднаха 3 грешки в
  `useGoogleDrive.js` и предупреждението за ефекта на Drive; поправките ги намаляват, нови не внасят) — правила `react-hooks/set-state-in-effect` (зареждане в ефект),
  `no-unused-vars`, `react-hooks/exhaustive-deps` (ефекти с умишлено непълни
  зависимости, за да не се пускат авто-качвания при всяко ре-рендиране),
  `react-hooks/static-components`, `react-hooks/immutability` (`buildBackupData` се
  ползва в ефект преди декларацията си) и `no-useless-escape`. Плъгинът е същият от
  първия комит; промените не внасят нови.
- Билдът предупреждава за chunk > 500 kB (един голям бъндъл, ~2.5 MB / ~700 kB
  gzip). Няма code-splitting.
- Автоматичните тестове (Vitest, `npm test`, 2026-12-03) са малък набор — **162 теста в 7 файла** в `tests/`, за по-малко от секунда:
  `money.test.js` (8, `roundCents`), `categoryMatch.test.js` (15), `backup.test.js` (43, `validateAndMigrateBackup` и
  `validCurrency`: невалидно копие, повредени редове, липсващи полета, формат 1.7, категории, валути и бюджети, правила на
  „Месечна проверка“, старо копие без профили), `monthSums.test.js` (13), `duplicates.test.js` (10, вкл. ключа с `type`),
  `monthlyCheck.test.js` (31, граници на месеци, 31-во число, `evaluateChecks`), `restoreDiff.test.js` (42).
  Проверени са само **чисти функции** (без IndexedDB, `window`, мрежа). **НЕ са покрити:** екраните и компонентите,
  `App.jsx` (напр. кога се пуска автоматичната „Месечна проверка“ и че текущият месец се пропуска; потокът на възстановяване;
  авто-качването), хуковете и IndexedDB (`db.js`), облакът (`supabase*.js`), Excel (`excel.js`), `exportBackup`/`importBackup`
  (ползват `document` и `FileReader`), PWA/Service Worker. Те остават за проверка в браузъра (`ПРОВЕРКА_НА_ТЕЛЕФОН.md`).
  **Допълнение 2026-12-04 (Claude):** добавени са още 5 файла — `formatters.test.js`, `fileName.test.js`, `historyNote.test.js`, `storageInfo.test.js` и `recurring.test.js` (`getPendingDates`/`getCustomDays` от `useRecurring.js`: 31-во число, високосна година, годишно 29.02, седмично, дневно, през N дни, крайна дата, граница 366) — общо **226 теста в 12 файла**, всички минават. Новото е команда `npm run check` (тестове + build; lint не е в нея заради известните проблеми) и локален pre-commit hook, който я пуска при всеки commit (`.git/hooks/pre-commit`, не е във версията).
  Тестовете не се пускат автоматично при публикуване във Vercel — пускай `npm test` преди комит на промяна в `src/utils` (при commit го прави hook-ът).
  Доказано е, че хващат грешки: във всеки етап функция е била счупена временно (напр. ключът за дубликати без `type`,
  `hasHistoryUntil` с `<=`, `getPreviousMonth` през деня) и съответният тест е падал; счупеното не е комитвано.
- Зависимости (С-04, С-04б): `glob` 15 е под `workbox-build`, който е писан за `glob` ^11 — build и `sw.js` са проверени
  (същите 14 записа в кеша; различен е само редът им), но при следваща промяна на `vite-plugin-pwa` провери `sw.js` пак.
  Ако `vite-plugin-pwa` излезе с `workbox-build`, който сам вече е поправен, `overrides` за `workbox-build` се маха.
- `package.json` `version` не отразява показваната версия (тя е в
  `UserGuideModal.jsx`, секция 1).

### 14.2 Съзнателно приети ограничения (без промяна в кода)

Тези случаи са известни и оставени нарочно:

- **Race condition при изтриване на профил**: тесен прозорец, в който фонов запис
  на транзакции в IndexedDB може да се застъпи с изтриването на профила. Оставен
  без поправка по решение на потребителя.
- **Нови профили от резервно копие — all-or-nothing**: няма частичен избор кои
  нови профили да се добавят при Restore — само „Да, добави ги“ / „Не, пропусни
  ги“.
- **Няма масово изчистване на бюджетни лимити**: лимитите се трият поотделно.
- **Периодът на бюджета не се превърта сам** към новия месец, освен при отметка
  „Винаги текущ месец“; картата „Разходи“ показва периода (одит 2026-10, 4-14).
- **Затваряне на чакащите повтарящи се („Затвори“/„×“) само ги отлага** до нов ден или
  нова чакаща дата; „Пропусни всички“ ги пропуска завинаги след потвърждение (4-07).
- **Полето „Категория“ се изчиства при фокус** (в новата транзакция и в
  повтарящите се) — оставено нарочно; няма риск от загуба на данни, защото запис
  без категория се отхвърля от валидацията.
- **Много голям период за осредняване** в „Месечна статистика“ (> 60 месеца) —
  показва се предупреждение, но стойността не се ограничава принудително.
- **Преименуване на профил не мести облачните файлове**: старите копия в Облака
  остават под старото име; показва се само предупреждение. „Възстанови“
  под новото име не ги намира, докато не се качи ново.
- **Лентата при провал на запис в IndexedDB е само уведомление** — данните, които не
  са записани, остават само в паметта. „Свали резервно копие“ чете от базата; ако тя не
  може да се прочете, се предлага копие само на отворения профил от паметта (7-02).
- **Браузър без Web Locks API**: многотабовото предупреждение просто не се показва
  (без друга промяна в поведението).

Приети при одит 2026-10 (разгледани и съзнателно оставени — `docs/audit/AUDIT_STATUS.md`, „не се добавят“):

- **Два раздела на един профил** — „последният записал печели“; предупреждението за втори
  раздел (§12) е достатъчно (1А-08).
- **Преименуване на категория не е „всичко или нищо“** — записите (транзакции, лимит,
  повтарящи се, филтри, правила) са отделни; при провален запис (на практика — няма място) част
  от тях остават със старото име. Нищо не се губи освен името; прозорецът казва какво точно не е
  записано и има „Опитай пак“ (Б6-1, Б6-1в).
- **Некачени промени отпреди белега `*_unsynced_change_at`** (стари версии) не са отбелязани —
  еднократно, качват се при следващата промяна (3-08).
- **Много стари копия без `recurringItems`/`savedFilters`** — при „Замести“ прозорецът „Ще бъдат
  изтрити или променени данни“ показва, че повтарящите се/филтрите изчезват, а записът ги оставя
  (липсващ списък не се пипа). Засяга само копия отпреди тези функции (3-16б).

---

## 15. Фини детайли по компоненти

Допълнение към таблицата в §8 — нетривиални поведения, които лесно се пропускат
при четене на кода.

### `TransactionForm.jsx`
- Показва името на активния профил и бутон ▾ до заглавието; клик отваря
  `ProfileModal`.
- Търсене на категория по начални букви; списъкът е нареден по честота на употреба
  през последната година. `categoriesWithCount` и `filteredCategories` са в
  `useMemo` (иначе всяко натискане на клавиш обхожда всички транзакции).
- **`amountTouchedRef` (useRef)**: вдига се на `true` само в реалния `onChange` на
  полето за сума; нулира се при отваряне на нова редакция и при reset. При
  `handleSubmit` по време на редакция: ако полето не е пипано → записва се
  `Number(amount)` директно, **без** `convert()` (полето вече държи точната EUR
  стойност); ако е пипано → `convert(amount)` както при нова транзакция. Това
  предотвратява двойна конверсия при редакция на транзакция с чужда валута.
- Съобщението за успех при редакция показва коректно `EUR`, когато полето не е
  докоснато (не активната чужда валута).
- **`stickyDate` / „Запази датата“**: при включено датата не се нулира след
  добавяне; показва се оранжево предупреждение. По време на редакция чекбоксът и
  предупреждението се скриват; след редакцията датата се връща към запазената.
  `savedStickyDateRef` се записва само ако е още `null` (за да не се презапише при
  започване на редакция на втора транзакция, докато тече първа).
- Смяна на тип (Разход↔Приход) по време на редакция изчиства категорията и полето
  за търсене (иначе се създават транзакции с несъответстващи тип/категория).
- Бутонът „Добави“ е най-долу — след секцията „Дата, описание и валута“.
- Бутонът с името на профила е `min-w-0` с `truncate` (пълното име — в `title`), а заглавието
  „Нова транзакция“ не се свива — дълго име не разширява картата и страницата (одит 2026-10, 4-21б).
- `onDirtyChange(isDirty)` казва на `App.jsx` дали формата е недовършена (избрана категория, сума,
  описание или отворена редакция) — за въпроса преди „Обнови“ (§11, 6-12).

### `TransactionList.jsx`
- Под 640 px (`sm`) редът е на две нива: категорията на цял ред (до 2 реда, `line-clamp-2`), под нея
  сумата, описанието и датата, а моливът и кошчето са вдясно (`icon-btn`, 40×40 на телефон); от 640 px
  нагоре — категорията с „…“ и сумата вдясно на един ред (одит 2026-10, 6-06, 4-19).
- „Зареди още“ се връща на първите 50 при смяна на филтъра („Филтриране“): `App.jsx` подава
  `filterKey` = `JSON.stringify(activeFilters)`, сравнението е при рендиране; при добавяне, редакция и
  изтриване не се нулира. При смяна на профил сортирането и филтърът по тип се връщат по подразбиране.
- „История (N от M)“ се показва само когато филтърът по тип („Разходи“/„Приходи“) скрива част от
  списъка.

### `CategoryManager.jsx`
- Грешката („Категория с това име вече съществува“, „Името не може да е празно“) е под реда, който се
  редактира или добавя (`role="alert"`); ако редът е най-долу, списъкът се превърта до нея
  (`scrollIntoView`) (одит 2026-10, 6-16).
- Прозорецът за изтриване изброява предварително какво е свързано с категорията (транзакции,
  повтарящи се, лимит, филтри, правила в „Месечна проверка“ — `getCategoryUsage`, 4-06, 4-20).

### `DateInput.jsx`
- Полетата са `w-9` (ден, месец) и `w-14` (година); на телефон са и по-високи (`pointer-coarse:py-2`, рамката без вертикален отстъп) — около 40 px вместо 20 (одит 2026-10, В4-5, 6-18).
- `buildValue` връща празен низ `""`, когато и трите части са празни (не `"//"`) —
  иначе изтрити дати оставяха фалшив „АКТИВЕН ФИЛТЪР“, период на бюджет не можеше
  да се изчисти и т.н.
- Водещата нула (напр. `"3"` → `"03"`) се добавя само когато фокусът напусне
  **цялата** дата (проверка чрез `document.activeElement` в `setTimeout(…, 0)`, не
  `event.relatedTarget` — ненадежден на мобилни), за да може да се въведе
  двуцифрено число, започващо с „1“, с пауза между цифрите.
- При ден 29 / месец февруари полето за година допуска 29 дни, докато годината не е
  напълно въведена (< 4 цифри); проверката за високосна година се прилага чак след
  пълно попълване. Ако пълната година е невисокосна, 29.02 става 28.02 **със
  съобщение** (одит 2026-10, 4-03).
- `onComplete` — само когато потребителят сам допише годината (не при допълването на
  нулите след blur), за да може формата да премести фокуса; при blur стойностите се
  четат от самите полета (4-02).

### `RecurringModal.jsx`
- Списъкът е нареден по деня от `startDate` (най-малкият ден — най-отгоре).
- Начална дата — задължително валидна (`isValidDate`, не само непразна); крайна
  дата — ако е попълнена, трябва да е валидна, иначе се приема за „безкрайна“.

### `PendingRecurringModal.jsx`
- При `variableAmount: true` полето за сума е с изрично означение `EUR` (сумата се
  записва директно, без конверсия).
- Бутонът „Добави избраните“ е неактивен, докато няма валидна (ненулева) сума за
  всяка избрана транзакция с променлива сума.

### `ChartsModal.jsx`
- 4 режима: `overall`, `rolling` (общо / по категории), `categories`, `pie`.
- Режимите по категории (`categories` и `rolling` → по категории) показват най-много
  `MAX_CATEGORY_LINES` = 10 категории с отделна линия — най-големите по обща сума за
  показаните данни (`buildCategorySeries`); останалите се събират в една линия за тип
  „Останалите N категории (разход/приход)“ (една-единствена останала категория от типа
  е с името си). Името на събраната линия няма `::`, затова не съвпада с истинска
  категория. Под графиката — бележка колко категории са събрани и че точно определени
  се избират във „Филтриране“. Над `MAX_LINE_DOTS` = 300 точки (месеци × линии)
  линиите са без кръгчета (одит 2026-10, 5-12).
- В режимите по категории се показва **един тип** — превключвател „Разходи / Приходи“
  (`categoryType`, по подразбиране разходи; приходите и разходите са на различни скали,
  5-12б). Ключовете „категория::тип“ се филтрират по избрания тип преди
  `buildCategorySeries`, затова лимитът от 10 линии е за типа, не общо. Тип без данни —
  „Няма разходи/приходи за показване“.
- Оста X: `interval="preserveStartEnd"` — Recharts сама пропуска етикетите, които не
  се събират, и пази първия и последния (5-9б). Точният месец при докосване се вижда в
  кутията над графиката.
- „Rolling avg“ (и двата подрежима): ред под графиката „данните започват от …“ (`historyGap`),
  когато период на осредняване > 1 и първите точки включват месеци преди първата
  транзакция (5-10б, помощните са в `historyNote.js`).
- Цветове на линиите: `getLineColor(key, index, categoryType)` — „Приходи/Разходи/Баланс“
  са с фиксирани цветове; категориите са по номер от `COLORS` (разходи, започва с
  червено) или от `INCOME_COLORS` (приходи, започва със зелено). Линиите и легендата
  ползват една и съща функция (5-12в).
- Pie chart прагът се помни в `localStorage["pie_threshold"]`.
- Tooltip данните се сравняват по label + брой елементи (не `JSON.stringify`) — за
  производителност при 80+ категории.
- Тежките изчисления са в `setTimeout(50 ms)`, за да се покаже „⏳ Изчисляване…“
  преди блокиращата операция.
- `rollingMonths` се споделя с `MonthlyStats` през state в `App.jsx`.

### `MonthlyStats.jsx`
- `getWindowMonths` брои от **последния завършен** месец (`i = 0`), не от месеца
  преди него; текущият незавършен месец не влиза.
- Rolling avg тук е **фиксиран** прозорец (последните X завършени месеца от днес);
  в `ChartsModal` е **подвижен** прозорец за всеки месец в таблицата.
- `handleExport` показва „Няма данни за експорт“ за 3 сек при 0 транзакции.

### `SummaryCards.jsx`
- `totalPercent` различава изрично „лимит не е зададен“ (`null`), „лимит 0 без
  разходи“ (`0%`) и „лимит 0 с разходи“ (безкрайност) — общ лимит `0` не се третира
  като „няма лимит“.
- Категориен лимит `0` с разходи над него също се брои за надвишен (последователно
  с общия лимит).

### `BudgetModal.jsx`
- `handleSave` отхвърля отрицателни лимити и период с `fromDate > toDate`.
- Списъкът „Добави категория“ проверява за наличие на ключ, не за истинност на
  стойността (категория с още празен лимит не бива да остава в списъка).

### `ImportExportModal.jsx`
- `mode="export"` + активен филтър → предупреждение преди експорт; без филтър →
  директно генерира и затваря.
- `mode="import"` → прозорецът е видим и има „Избери файл“ и „Откажи“; отказ от
  избора се хваща със собствен слушател за `cancel` (5-8). Невалидни редове → списък
  кои редове и защо, нищо не се зарежда. Валиден файл → стъпка „confirm“ с брой и сума
  по тип и периода; „Да, зареди новите данни“ чака записа („Записване…“) — при провал
  прозорецът остава с „Опитай пак“ / „Затвори“ (екранът се връща към старите данни),
  категориите от файла се добавят само при успех (7-09).

### `MergeProfileModal.jsx` / `CopyTransactionsModal.jsx`
- И двата са тристъпкови (избор → дубликати → готово). Дубликати: дата + категория
  + тип + сума (разлика < 0.01) през общата `splitDuplicates` (§7.17 — по групи, не всеки с всеки,
  5-16), чекбоксите по подразбиране изключени.
- Всяка внесена/копирана транзакция получава **ново уникално id** (с пореден номер
  в партидата — виж §16, т. 74), за да не се губят записи при съвпадащи id.
- И двата добавят категориите, които активният профил няма, без значение на
  главни/малки букви (`linkCategories` — одит 2026-10, 1А-16, 5-6) — **само категориите на
  внесените транзакции**, не целия списък на профила от копието (5-13): общата `addMissingCategoriesOf`
  в `App.jsx` ги ползват и `handleMergeImport`, и `handleCopyTransactions`.
  `CopyTransactionsModal` показва „Добавени категории“ в стъпката „готово“ и чете
  транзакциите на другия профил директно от IndexedDB (`runTx`; прочетеното се води по „профил#опит“,
  така че бавен отговор за предишен профил не се ползва — 5-17; провал → червено съобщение, „Опитай
  пак“ и блокиран „Напред“ — 7-08; докато тече четенето — „Зареждане на транзакциите…“).
  Транзакциите на **активния** профил (за дубликатите) идват от паметта на `App.jsx`
  (`existingTransactions`, `existingReady` = заредени) — „Напред“ е блокиран, докато не са заредени.
- `MergeProfileModal`: файлът минава през `validateAndMigrateBackup` (както при възстановяване;
  грешният файл дава съобщение в прозореца, без „Възстановяването не започна.“ — 5-13б; старо копие
  без профили получава „По подразбиране“). Падащите списъци с категории се строят от транзакциите
  на избрания профил, не от `profileCategories` (за профил без запис там се показваха категориите на
  друг профил — 5-13). Смяна на профил от копието или на файла чисти отметнатите категории (5-14).

### `ProfileModal.jsx`
- `canClose` (по подразбиране `true`); `App.jsx` подава `profiles.length > 0`. При
  0 профила бутонът „×“ се скрива и се показва „Създайте първи профил…“.
  Също при 0 профила бутоните „Импортирай данни от резервно копие…“ и „Копирай транзакции…“ не се
  показват — вместо тях стои подсказка „След като създадете профил…“ (без профил няма къде да се внесат
  данни; преди бутонът затваряше задължителния прозорец и внесените транзакции никога не се записваха —
  одит 2026-10, 7-05, 6-15). `App.jsx` не отваря „Импортирай“/„Копирай“ без активен профил.
- При преименуване — предупреждение, че облачните копия остават под старото име.
- „Създай“ и „Запази“ (преименуване) са заключени („Създаване…“/„Запазване…“), докато тече записът;
  провален запис → червено съобщение под полето, профилът/името не се променят (1А-13, 1А-13б).
- „Да, изтрий“ **чака** `onDelete` (`handleDeleteProfile` → `true`/`false`): докато тече, бутоните са
  заключени („Изтриване…“); при успех потвърждението се затваря, при провал остава със съобщение „Не е
  изтрит — опитай пак. Профилът … и данните му са запазени“ и бутон „Опитай пак“ (1А-12, 7-09). Преди
  `onDelete(p.id); setConfirmDeleteId(null)` не чакаше — прозорецът се затваряше като при успех, а
  грешката оставаше неовладяна.
- Картата е `max-h-[90dvh] overflow-y-auto` (на малък екран, напр. 667×375, всички бутони се достигат);
  името на профила в реда е `truncate` (иконите, „активен“ и бутоните са `shrink-0`), с `title` за пълното
  име; в потвърждението за изтриване и в съобщенията за грешка дългото име се пренася (`break-words`)
  (одит 2026-10, 4-21).
- „Копирай транзакции от друг профил“ се показва само при **поне 2 профила**; при един стои подсказка
  „Копирането… е възможно, когато имате поне два профила“ — иначе списъкът „От кой профил“ е празен
  (7-05б). „Импортирай данни от резервно копие…“ остава и при един профил.

---

## 16. История на одитите и поправките (хронологично)

Този раздел обяснява **защо съществува** голяма част от нетривиалния код —
всяка точка описва поправен бъг или съзнателно решение, датирано по одити. Точките до
одит 2026-10 са пренесени от вече изтрития `Техническо_описание_20260719.docx`.

### Одит юли 2026 — цялостен преглед

- **25.** `App.jsx` — авто-качването (Drive/Облак) вече изчаква пълното зареждане
  на всички hooks (`profilesLoaded`, `transactionsLoaded`, `categoriesLoaded`,
  `filtersLoaded`, `currencyLoaded`) преди да провери skip-флага. Преди това
  отделните зареждания „изразходваха“ флага преждевременно и първата истинска
  промяна задействаше нежелано качване веднага след отваряне.
- **26.** `useCurrency.js`, `useBudgets.js` — добавена `cancelled` защита в
  зареждащия `useEffect` (както в `useTransactions`/`useCategories`): при много
  бърза смяна на профили закъсняло зареждане можеше да запише чужда
  валута/бюджети върху текущия профил.
- **27.** `useSupabaseStorage.js` — връзка с Облака изисква сесия **без**
  `provider_token` (`session?.user && !session?.provider_token`): вход през Google
  Drive докато Облакът е активен създаваше валидна сесия, която hook-ът грешно
  четеше като „още вписан в Облака“.
- **28.** `DateInput.jsx` — водещата нула се добавя само при напускане на цялата
  дата (`document.activeElement` в `setTimeout(…,0)`), не при преход между
  полетата — иначе двуцифрено число, започващо с „1“, не можеше да се въведе с
  пауза.
- **29.** `formatters.js` `isValidDate` — вече се ползва последователно за
  отхвърляне на **непълни** (не само невалидни) дати в `RecurringModal`,
  `BudgetModal`, `FilterBar`. Преди това непълна дата (само ден) минаваше мълчаливо
  и даваше повтарящи се транзакции, които никога не генерират чакащи, и
  бюджетни/филтърни периоди, които изглеждат зададени, но реално са неограничени.
- **30.** `App.jsx` — „Откажи“ в `showRestoreConfirm` вече чисти
  `conflictProfiles`, `conflictChoices`, `nameOnlyMatchIds` — иначе следващо
  възстановяване показваше остарели предупреждения и можеше тихо да приложи забравен
  избор.
- **31.** `App.jsx` — `showRestoreDuplicates` вече има бутон „Откажи“, който спира
  **цялото** възстановяване (преди единствената опция „Потвърди“ винаги добавяше
  поне уникалните транзакции).
- **32.** `App.jsx` — прозорецът „Изтриване на всички данни“ показва предупреждение,
  че Drive/Облакът няма да се обнови автоматично (auto-sync нарочно пропуска
  качване при 0 транзакции — защита срещу презапис на облака с празни данни).
- **33.** `App.jsx` — `showDataPanel` вече се пази в `localStorage`
  (`data_panel_open`): свързването с Google Drive пренасочва цялата страница и
  нулира React state, което иначе затваряше панела „Данни“ след всяко свързване.
- **34.** `UserGuideModal.jsx` — версия 1.9.0 → 1.9.1; секции 15 и 16 обновени.

### Одит 15.07.2026 — продължение

- **35.** `supabaseStorage.js` / `useSupabaseStorage.js` / `App.jsx` — качването и
  изтеглянето подават и `profileId` (последни 4 знака) в името на файла:
  транслитерацията кирилица→латиница може да даде съвпадащи имена за различни
  профили (напр. „Мария“ и „Maria“), при което единият презаписваше другия.
- **36.** `App.jsx` — `setLastSupabaseUploadDate` вече се вика и при двата авто
  режима (`onChange` и `daily`), не само при ръчно качване — иначе датата под
  бутона се обновяваше едва след презареждане.
- **37.** `googleDrive.js` — `escapeDriveQuery()` екранира `\` и `'` преди
  вграждане на името на профила в `q=name contains '…'` — апостроф (напр.
  „O'Brien“) чупеше заявката.
- **38.** `ProfileModal.jsx` / `App.jsx` — `canClose` prop; при 0 профила „×“ се
  скрива + пояснение „Създайте първи профил…“.
- **39.** `App.jsx` — при първо включване на брояча за напомняне
  (`last_backup_reminder_date` липсва) само се записва датата, без да се показва
  модалът веднага — нов потребител вече не получава напомняне веднага след първата
  транзакция.
- **40.** `App.jsx` — при „Не, пропусни ги“ за нови профили `restoreDoneType` ползва
  `choice: "skipped"` и диалогът показва „ℹ️ Профилите не бяха добавени.“ вместо
  „✅ … успешно“.
- **41.** `SummaryCards.jsx` — `totalPercent` различава `null` / `0%` / безкрайност
  (общ лимит „0“ не е „няма лимит“).
- **42.** `TransactionForm.jsx` — `categoriesWithCount` и `filteredCategories` в
  `useMemo` — иначе всяко натискане на клавиш обхождаше всички транзакции.
- **43.** Съзнателни решения без промяна в кода: (1) race condition при изтриване
  на профил + фонов запис — оставен; (2) няма частичен избор на нови профили при
  Restore; (3) няма масово изчистване на бюджетни лимити.

### Одит 16.07.2026 — бъгове 1–20 и нови функционалности

- **44.** `useTransactions.js` — `editTransaction` изгражда записа върху
  съществуващата транзакция (`{ ...t, ...updatedTransaction, id }`) —
  **КРИТИЧЕН**: формата не подава `profileId`, редактираната транзакция го губеше и
  изчезваше от списъка след презареждане (оставаше „осиротяла“ в IndexedDB).
  Еднократно почистване е направено с временен код, който после е премахнат.
- **45.** `useCurrency.js` / `useBudgets.js` / `useCategories.js` — добавен
  `loadedForProfileRef`: записващият `useEffect` пише само когато данните в паметта
  са именно за текущия `profileId` — иначе при смяна на профил за кратко записваше
  данните на стария под id-то на новия.
- **46.** `useRecurring.js` / `useSavedFilters.js` — `cancelled` защита в
  зареждащия `useEffect` (както `useTransactions`) — иначе бърза смяна на профили
  можеше да зареди чужди повтарящи се/филтри в текущия.
- **47.** **НОВО:** активният филтър се пази per-профил. Нов store `last_filter`
  (`keyPath id = profileId`); `DB_VERSION` 8 → 9. При смяна на профил филтърът се
  нулира, после се зарежда запазеният (с `lastFilterLoadedForRef` защита); запис с
  300 ms debounce; при изтриване на профил записът в `last_filter` се трие. „Изчисти
  филтър“ също се помни, включително през презареждане.
- **48.** `db.js` — `req.onblocked` handler с `alert`: при надграждане на схемата
  (8→9) стара версия в друг таб блокираше отварянето безкрайно и приложението
  изглеждаше празно без обяснение.
- **49.** `DateInput.jsx` — `buildValue` връща `""` при трите празни части (не
  `"//"`): фалшив „АКТИВЕН ФИЛТЪР“, невъзможност да се изчисти период на бюджет,
  невъзможност крайна дата на повтаряща се да се върне към „безкрайна“.
- **50.** `useTransactions.js` / `App.jsx` — `deleteTransactionsByCategory` и
  `reassignTransactionsCategory` вече приемат и филтрират по `type` —
  **КРИТИЧЕН БЪГ 20**: категории с еднакво име в разходи и приходи (напр. „Наем“,
  „Акции“, „P2P“) — изтриването на разходната изтриваше и приходните транзакции.
- **51.** `App.jsx` / `CategoryManager.jsx` — при „Запази като Без категория“
  категорията „Без категория“ се добавя автоматично в списъка на съответния тип —
  иначе преназначените транзакции не влизаха в Excel експорта и не се филтрираха.
  Опцията се скрива при изтриване на самата „Без категория“.
- **52.** `App.jsx` — auto-sync ефектите работят със **снимки** на данните
  (`driveSnapshotRef` / `supabaseSnapshotRef`) вместо с бинарни skip-флагове;
  `driveConnected` / `supabaseConnected` / `supabaseEnabled` са в зависимостите.
  Следствие: (а) „Веднъж дневно“ качва при първото отваряне за деня; (б) „При всяка
  промяна“ не губи първата промяна след отваряне. Снимката се нулира при смяна на
  профил. Прието ограничение: транзакция в първите ~1–2 сек след смяна на профил
  може да пропусне едно `onChange` качване.
- **53.** `db.js` + всички hooks + `App.jsx` — видимо уведомяване при провален
  запис в IndexedDB: `onDBWriteError(callback)` / `reportDBError()`; записващите
  функции викат `reportDBError()` в `error` клоновете; `App.jsx` показва червена
  лента „Проблем при запазване на данните…“. Преди провалите бяха само
  `console.error` и данните тихо се губеха.
- **54.** `TransactionForm.jsx` — смяна на тип по време на редакция изчиства
  категорията и търсенето (иначе транзакции с несъответстващи тип/категория).
- **55.** `PendingRecurringModal.jsx` — изрично `EUR` при „Променлива сума“.
- **56.** `BudgetModal.jsx` — `handleSave` отхвърля отрицателни лимити и обърнат
  период.
- **57.** `TransactionForm.jsx` — `savedStickyDateRef` се записва само ако е `null`
  (иначе редакция на втора транзакция при включено „Запази датата“ презаписваше
  запазената дата).
- **58.** `googleDrive.js` — `checkDriveResponse`: всеки fetch се проверява за
  `res.ok`; 401/403 → „Сесията е изтекла…“; иначе потокът продължаваше с `undefined
  folderId` и завършваше с подвеждащо „Грешка при качване“.
- **59.** `SummaryCards.jsx` — категориен лимит `0` с разходи над него се брои за
  надвишен (последователно с т. 41).
- **60.** `ImportExportModal.jsx` — експорт при 0 транзакции показва „Няма данни за
  експорт“ вместо празен файл.
- **61.** `MonthlyStats.jsx` — предупреждение при период за осредняване > 60 месеца
  (без твърд лимит).
- **62.** `useSupabaseStorage.js` — `connectWithEmail` ползва `setConnectedBoth(true)`
  (иначе `connectedRef` оставаше разсинхронизиран за кратко).
- **63.** `ProfileModal.jsx` — предупреждение при преименуване, че облачните копия
  остават под старото име (най-консервативно решение — само информиране).
- **64.** `index.html` — `lang="en"` → `lang="bg"`.
- **65.** Съзнателни особености: тесният прозорец от т. 52; т. 61 и т. 63 са
  решени с предупреждение, не с твърда мярка; лентата от т. 53 е само уведомление.

### Одит 17.07.2026

- **66.** `supabaseStorage.js` — `uploadBackupToSupabase`: новият файл се качва
  **първо** (upsert), старите се трият след успех — иначе прекъсване по средата
  оставяше облака без никакво копие.
- **67.** `App.jsx` — условието „спри авто-качване при 0 транзакции“ важи само при
  **точно един** профил; при повече профили auto-sync продължава (копието включва
  всички профили). Защитата срещу качване на изцяло празно копие (напр. след „Изтрий
  всички данни“ с един профил) е запазена.
- **68.** `App.jsx` `finishRestoreForProfile` — при „Обедини“ запазените филтри се
  **сливат** с локалните (както категориите и повтарящите се), не ги заместват.
- **69.** `App.jsx` — `completedRestoreProfilesRef`: финалното „Възстановяването е
  завършено“ изброява всички обработени профили, вкл. при поток с дубликати.
- **70.** `TransactionForm.jsx` — съобщението за успех при редакция показва `EUR`,
  когато полето за сума не е докоснато.
- **71.** `App.jsx` `buildBackupData` / `backup.js` `exportBackup` — `version`
  1.5 → 1.6 (форматът вече включва `profileCurrencies` и `profileBudgets`).
- **72.** `backup.js` / `excel.js` — `sanitizeFileName`: заменя `/ \ : * ? " < > |`
  в името на профила преди името на сваления файл (`.json` и `.xlsx`). От 5-24 е в общата
  `fileName.js` (§7.16) и чисти повече.
- **73.** Съзнателна особеност: полето „Категория“ продължава да изчиства избраната
  стойност при фокус — без риск (запис без категория се отхвърля от валидацията).

### Одит 19.07.2026 — цялост на данните

- **74.** `useTransactions.js` / `MergeProfileModal.jsx` / `CopyTransactionsModal.jsx`
  / `App.jsx` (`finishRestore`, `handleAddNewProfilesConfirm`) — id-тата на
  транзакции, добавяни на партиди, вече включват и пореден номер в партидата (както
  импорта от Excel). Преди уникалността разчиташе на 6 случайни знака с един и същ
  времеви печат — при голяма партида имаше реален шанс две транзакции да получат
  съвпадащо id и базата тихо запазваше само едната.
- **75.** `App.jsx` — предупреждение при едновременно отворено приложение в два
  раздела/прозореца (Web Locks API, `navigator.locks`): първото копие заема знак,
  всяко следващо вижда зает знак и показва оранжева лента. Записите в IndexedDB са
  пълна снимка, така че работа на две места можеше тихо да презапише промени. Без
  Web Locks (рядко) предупреждението просто не се показва.
- **76.** `DateInput.jsx` — при ден 29 / февруари полето за година допуска 29 дни,
  докато годината е непълна; проверката за високосна година — чак след пълно
  попълване (иначе `29/02/2024` тихо ставаше `28/02/2024`).
- **77.** `MonthlyStats.jsx` — `getWindowMonths` брои от последния завършен месец
  (`i = 0`), не от предходния (цикълът стартираше от `i = 1` и изключваше най-
  скорошния завършен месец).
- **78.** `BudgetModal.jsx` — списъкът „Добави категория“ проверява за наличие на
  ключ, не за истинност на стойността (козметично: категория с празен лимит
  оставаше в списъка).

### Одит 21.07.2026 — уведомяване за нова версия

- **79.** `vite.config.js` — `registerType` „autoUpdate“ → „prompt“;
  `injectRegister: false` — новата версия не се активира тихо.
- **80.** `App.jsx` — регистрация на service worker чрез `registerSW()` от
  `virtual:pwa-register`; при `onNeedRefresh` — синя лента „Налична е нова версия…“
  с бутон „Обнови“; `registration.update()` на всеки час. Механизмът засяга само кои
  JS/CSS файлове са активни — не пипа IndexedDB, Supabase, Google Drive или
  потребителски данни.
- **81.** `UserGuideModal.jsx` — версия 1.9.5 → 1.9.6; секция 1 обновена.

### След тази сесия (2026-09-07)

- **82.** `App.jsx` — добавен общ прозорец за изрично потвърждение (`confirmDialog`)
  за 6 чувствителни действия в раздел „Данни“; `UserGuideModal.jsx` — бележки в
  секции 15, 18, 19. Пълни подробности в §13.

### След тази сесия (2026-09-13)

- **83.** `App.jsx` — вграденият надпис „автоматичното качване е изключено“ в
  Drive/Облак секциите е заменен с модален прозорец (`autoUploadNotice`), който
  изисква изрично затваряне и се показва само при реално свързване (не и при
  презареждане на вече активна сесия) — `sessionStorage` флаг за Drive (заради
  OAuth пренасочването), `useRef` преход за Облака. Пълни подробности в §9.2.1.

### Одит 2026-10 (2026-10-25 … 2026-12-02, завършен)

Цялостен одит в 7 части. Всички файлове на одита са в папка [`docs/audit/`](docs/audit) (преместени
там при финала — до тогава бяха в главната папка): частите `AUDIT_2026-10_част-*.md`, `AUDIT_STATUS.md`,
`AUDIT_FIXED.md`, `AUDIT_PROMPTS.md` и списъкът за ръчна проверка `ПРОВЕРКА_НА_ТЕЛЕФОН.md`.
Обобщената таблица на част 7 има
**132 находки** — 3 критични, 13 високи, 48 средни, 68 ниски (131 в кода + Р-24; дубликатите
1А-17/3-03, 1А-07/2А-03, 5-5/6-11 са броени веднъж; 4-12 е частен случай на 1А-02, 2А-15 е опровергана
още в част 2Б, 2Б-05 и 6-20 са само за документа). Редът на поправяне е в част 7, §5; решенията — в
`AUDIT_STATUS.md`, а подробностите за всяка поправка (какво е възпроизведено, как е проверено) — в
`AUDIT_FIXED.md`. Номерата по-долу са номерата на находките. Последен комит преди одита: `c2c62a7`.

**Резюме (по `AUDIT_FIXED.md`):**
- **130 от 132 поправени** (108 реда в таблицата „Поправени находки“ — свързаните находки са в един
  комит); **2 опровергани** при поправките: 1Б-01 (провалено четене не води до запис — `isLoaded`
  остава `false`) и 4-20 (покрита от 4-06/Б6-2 — прозорецът за изтриване на категория вече изброява
  транзакциите). Частта (б) на 1Б-03 също е опровергана (останалото е поправено).
- **21 нови точки**, открити по време на поправките (остатъци „б/в“, Б6-1б, Б6-1в, Г-б) — всички
  поправени.
- **47 неточности в документите** (Д-01…Д-23 в този файл, Р-01…Р-24 в ръководството) — поправени
  или вече верни след поправките в кода.
- 5 разгледани остатъка са **съзнателно оставени** (§14.2, „Приети при одит 2026-10“).
- `npm run lint`: 40 проблема в началото → **31** накрая (26 грешки, 5 предупреждения; нови няма).
- Много от поправките (облак, Drive, телефон) са проверени само в браузъра на компютър и с
  подменени отговори на Supabase/Google — проверката на телефон с реални акаунти е отделен списък
  (`docs/audit/ПРОВЕРКА_НА_ТЕЛЕФОН.md`, 21 стъпки).

**А — най-рисковите:**
- `dbf6974` (1А-01, 1А-03, 1Б-04) — две бързи смени на профил вече не изтриват
  транзакциите на междинния; транзакция, добавена по време на зареждането, не се губи;
  прочетеното не се записва обратно.
- `f52e868` (1А-08) — последните промени преди затваряне на таба (снимка в
  localStorage, §6.2).
- `5052d33` (3-01), `e68596c` (3-06) — копието в Облака се намира по име на ново
  устройство; безопасно име на файла.
- `b0b819c`, `c00bbb2`, `23c3b99` (7-01) — по 14 датирани копия в Облака и в Drive и
  пазач при рязко намаляване на транзакциите.
- `68f59b7` (3-05) — URL-кодиране на заявките към Drive.
- `a41d628` (3-04) — първо качване от ново устройство пита, ако в облака има копие.
- `3037d72` (1А-17, 3-03) — „Изтрий всички данни“: верен текст и пазач преди качване.
- `bb98d05` (3-15) — преведени съобщения при облачно възстановяване.

**Б — мрежата за безопасност и възстановяването:**
- `5609a3e` (7-07) — `ErrorBoundary` (аварийният екран).
- `77974d5`, `45c38ed`, `cadbd06` (1А-04, 1А-05, 1А-06, 1А-09, 1А-10, 1А-11) — общ
  `runTx`, `replaceByProfile`, затворена връзка, повреден запис.
- `1b3cd2e`, `76e5065`, `d733e4c`, `38240af` (2А-01, 2Б-01, 2А-10, 2А-11, 2А-19,
  2А-05) — грешки по време на възстановяване, блокиран екран, без двойно натискане.
- `ce4e498` (2А-06, 2А-20, 3-15) — `validateAndMigrateBackup`.
- `b6dce84` (2А-07, 2А-18, 2Б-04), `f73ff30` (2А-08), `ac29dac` (2А-02),
  `637359a` (2А-13, 2Б-03), `0c17d28` (2А-09), `be0b15a` (2А-14), `dd5febb` и
  `0b1d90d` (2А-16), `e172294` (2Б-02) — потокът на възстановяване (§10.4).
- `320e7b9`, `29781c0`, `65f13c9` (Б2а) — постоянно хранилище, заето място, лента
  „Няма място на устройството“.
- `8d5cc2e` (7-02, 2А-12) — `buildBackupData` цяло или изобщо не.
- `1f283dc` (1А-07/2А-03, 2А-04, 2А-17) — повтарящи се и филтри при „Обедини“.
- `95c0c11`, `985d45f`, `b813774`, `c745708`, `cd64d25`, `98d1058`, `bd806ad`
  (1А-02, 1Б-03, 1Б-02, 7-04, 7-10, 6-09, 4-07, 4-10, 4-11) — чакащите повтарящи се и
  графикът им (§6.7).
- `9a52170` (3-02), `45f6b7d` (3-11), `3792730` (3-12), `518f8f0` (3-14),
  `0062a0e` (3-13), `8aa74a0` (3-07), `d4dc021` (3-08), `1b66b21` (3-09),
  `820106d` (3-10), `fd0a453` (3-14б), `dcbff25` (3-16), `0d5eb16` (3-08б) — облакът и
  авто-качването (§7.5–§7.7, §9).
- `f925e01`, `08d8248`, `3463dfe`, `5ff0f71` (4-01, 7-03, Б6-1в, 4-06, Б6-1б) —
  преименуване и изтриване на категория минават през всичко, което сочи към нея.
- `d5620c8` (5-6), `7c2653f` (1А-16) — категориите извън списъка и главните/малките
  букви при импорт, „Обедини“ и копиране.
- `a00280b`, `861ce21`, `033d468`, `b8525f4`, `c0f9d9d` (5-2, 5-3, 5-4, 5-18, 5-5,
  6-11, 5-8, 6-10, 5-23, 7-09, 5-19, 5-19б) — импорт и експорт към Excel, сваляне на
  файлове.
- `ac06802`, `82e6332`, `2ad36ec` (6-02, 6-03, 6-01, 6-05) — височина на прозорците и
  стекът от банери горе.

**В — дати, форми, графики:**
- `0d85b2b` (4-05, 4-18, 1А-15, 5-15) — `parseDate` само за пълна и реална дата.
- `24e8630` (4-02, 4-15), `c78b4a7` (4-03, 4-17) — `DateInput` и филтърът.
- `129a275` (4-04, 7-06), `8301323` (4-09) — редакцията на транзакция.
- `42448f2` (4-16, 4-13) — горна граница 1 000 000 за суми и лимити.
- `7f132d7` (4-14) — „Винаги текущ месец“ за бюджета.
- `adde221` (5-1), `6fe82fa` (5-7), `0437ac7` (5-9), `e03e534` (5-10),
  `d721a1e` (5-11) — „Графики“, „Месечна статистика“ и Excel статистиката.
- `a0d96b9` (5-12) — „По категории“ в „Графики“: до 10 линии + „Останалите N категории“ вместо
  линия за всяка категория (80+ линии в 15 повтарящи се цвята).
- `712622b` (5-20) — Excel отчетът, Excel „Месечна статистика“ и екранът „Месечна статистика“
  смятат сумите с едно обхождане (`monthSums.js`) вместо обхождане на всички транзакции за всяка
  клетка: при 5 000 транзакции и 88 категории „Месечна статистика“ в Excel от 14–34 s става ~0,4 s,
  годишният отчет от 3,7 s — 0,9 s; числата са същите.
- `725a68a` (5-21) — формулите в Excel (СУМА, ОБЩО, БАЛАНС) носят кеширан резултат
  (`{ formula, result }`) — мобилни прегледачи и прегледът в имейл/облак, които не смятат
  формули, вече не показват празни клетки; Excel и LibreOffice пак преизчисляват.
- `248b92c` (5-22) — „Месечна статистика“ в Excel без нито един завършен месец (януари с данни само
  от текущата година; бъдещи дати) не сваля работна книга без листове, а хвърля грешка
  (`noCompletedMonths`), показана като „Няма завършени месеци за експорт“ в `MonthlyStats.jsx`.
- `919db5b` (5-24) — името на профила във файловете (`.xlsx`, `.json`, аварийното копие) минава през
  общата `fileName.js` (§7.16): без контролни знаци, водещи/крайни точки и интервали, до 60 знака.

**В3 — профили, импорт и копиране от друг профил:**
- `31f0012` (5-13, 5-14, 5-13б) — „Импортирай данни от друг профил“: проверка на файла,
  категориите от транзакциите на избрания профил, чистене на отметките при смяна; към активния
  профил се добавят само категориите на внесените транзакции (§15).
- `165f79e` (5-16, Д-19) — проверката за дубликати е в общата `duplicates.js` (§7.17) с групиране по
  дата|тип|категория: „Копирай“ при 10 000 съществуващи и 5 000 входящи транзакции 3 053 ms → 86 ms;
  мъртвата `findDuplicates` в `excel.js` е премахната.
- `99b6baa` (5-17, 7-08) — `CopyTransactionsModal`: четенето на транзакциите на профила-източник е с
  `runTx` и защита от остаряване (отговор за вече сменен профил се пренебрегва), при провал — съобщение
  с „Опитай пак“ вместо „0 транзакции“; дубликатите се търсят в транзакциите на активния профил от
  паметта (подават се от `App.jsx`), а не с второ четене на базата (§15).
- `18e28d2` (7-05, 6-15) — при 0 профила „Профили“ не предлага „Импортирай…“/„Копирай…“ (подсказка
  вместо тях); `App.jsx` не ги отваря без активен профил (§15).
- `c0a1ccb` (1А-13, 1А-13б) — `createProfile`/`renameProfile` връщат `{ ok, reason }`, не допускат две
  записвания наведнъж и не показват профил/име, което не е записано; `ProfileModal` заключва „Създай“/
  „Запази“ докато тече записът и показва „Не е записано — проверете свободното място…“ (§6.1).
- `38ce9b9` (1А-12, 7-09 за ProfileModal) — изтриването на профил е **една**
  транзакция върху всички 9 store-а (`deleteProfileData`, `runMultiTx` в `db.js`): при провал няма
  профил с изтрити транзакции, остатъци в бюджетите или необработена грешка; `ProfileModal` чака записа
  и показва „Не е изтрит — опитай пак“. Махнати са отделните `deleteProfile*`/`deleteAllByProfile`
  функции по hooks (§6).
- `3642e91` (4-21, 7-05б) — `ProfileModal`: картата е с `max-h-[90dvh]
  overflow-y-auto` (на 667×375 със заредена форма за преименуване прозорецът беше 534 px при екран 375,
  горният ръб на −79 px, без скрол), дългото име се подрязва с „…“ (`truncate`, иконите не се свиват и не
  излизат извън реда), в съобщенията за изтриване/грешка се пренася (`break-words`); „Копирай транзакции…“
  се показва само при поне 2 профила — при един стои подсказка (§15).
- `452e19f` (7-09б, В3-8) — „Изтрий всички данни“ чака записа (`handleDeleteAll` в
  `App.jsx`): успех → белегът за облачните копия (`markDeletedAll`, броят е от преди изтриването) и
  затваряне; провал → прозорецът остава с „Транзакциите не са изтрити“, „Опитай пак“ и „Затвори“
  (връща екрана към запазените транзакции), без белег (§13.5).

**Остатъци — възстановяване и облак:**
- `86c16a8` (3-08в) — въпросът „Да кача ли възстановените данни?“ качва и във файла на
  всеки неактивен профил, който възстановяването е сменило („Замести“, „Обедини“, нов профил), не само
  на отворения и на тези с некачени промени отпреди него (§10.4); провалено „Качи“ връща белега на
  профила и той се качва сам при връщане на интернета/връзката.
- `3ba70f1` (1А-16б) — при възстановяване (файл, Drive, Облак) транзакциите, повтарящите
  се и запазените филтри от копието приемат изписването на категорията от списъка на профила („наем“ при
  „Наем“ → „Наем“), както при импорт/„Обедини“/копиране (1А-16); вероятните дубликати при „Обедини“ не
  различават главни/малки букви (`splitDuplicates`), прозорецът „Ще бъдат изтрити…“ — също (§10.4).
- `a30efb9` (1Б-03в) — „Добави избраните“ в прозореца с чакащите на вече неактивен профил
  (профилът е сменен с клавиатура зад прозореца) пуска проверката наново (`pendingRecheck`): чакащите на
  новия профил излизат веднага, а не при следваща промяна или в нов ден (§6.7).

**В4 — общо за прозорците и мобилното:**
- `122ba1f` (6-04, 6-07, 6-08, 6-05 (част), 1Б-03в (Tab), В4-1) — общ
  компонент `Modal` (`src/components/Modal.jsx`, §8); през него минават всички прозорци от
  `src/components/` (16 прозореца в 14 файла); височините са в `dvh` вместо `vh` (на телефон с
  видима адресна лента долните бутони не се отрязват); докато има отворен прозорец, страницата
  отзад не се върти (`overflow: hidden` на `body`, общ брояч; вътрешните скролиращи области са с
  `overscroll-behavior: contain`); `role="dialog"`, `aria-modal`, `aria-labelledby`; фокусът влиза
  в прозореца, Tab не излиза от него (1Б-03в: Tab вече не стига до бутона на профила под отворен
  прозорец) и се връща при затваряне; Escape прави същото като „Затвори“/„Откажи“/„Назад“.
- `6a74863` (6-04, 6-07, 6-08, 6-05, В4-2) — същото за 18-те прозореца в
  `App.jsx`: съобщенията за Drive/Облака, „Нова парола“, „Вероятни дубликати“, „Нови профили“,
  „Съвпадащи профили“, „Изберете резервно копие“, „Възстановяване от резервно копие“,
  предупреждението за обща връзка, `confirmDialog`, „Още една стъпка“, напомнянето за копие,
  „Възстановяването е завършено“, „Възстановяването спря поради грешка“, „Изтриване на всички данни“
  и екранът „Възстановяване…“. Слоевете са същите (`z-50`, `z-[100]`, `z-[110]`, `z-[115]`); при два
  прозореца един върху друг Escape и Tab действат само в горния, а скролът се връща чак след
  затварянето на последния. „Откажи“ на „Съвпадащи профили“, „Възстановяване от резервно копие“ и
  `confirmDialog` са именувани функции (`cancelConflictModal`, `cancelRestoreConfirm`,
  `cancelConfirmDialog`), които ползват и бутонът, и Escape. „Възстановяване…“ е
  `role="alertdialog"` с `aria-busy` и без `onClose` (Escape не го затваря); „Изтриване на всички
  данни“ не се затваря с Escape, докато тече записът. Останалите `vh` (четири прозореца:
  „Вероятни дубликати“, „Изберете резервно копие“, „Възстановяване от резервно копие“, „Възстановяването спря“) са в `dvh`.
- `41a2c5e` (6-14, В4-3) — „Назад“ (бутонът на Android, жестът на iPhone,
  бутонът на браузъра) затваря най-горния прозорец вместо да излиза от приложението (`Modal.jsx`, §8);
  ръководството, секция 1 — съвет. Не е проверено на телефон (за списъка на финала).
- `1b8990b` (6-12, В4-4) — „Обнови“ при отворен прозорец, процес или недовършена
  форма пита „Страницата ще се презареди — незавършеното ще се загуби“; след ✕ на лентата остава ред
  „Налична е нова версия — Обнови“ в панела „Данни“ (и бележка до заглавието при свит панел). Списъкът с
  отворените прозорци е в новия `src/utils/modalStack.js` (`Modal.jsx` го ползва; §8, §11).
  Реалната смяна на версия с service worker не е проверена в браузъра (вграденият не регистрира
  service worker) — за списъка на финала.
- `886f06c` (6-13, 6-17, 6-18, В4-5) — на телефон (`pointer: coarse`) полетата са на 16 px (без приближаване на iOS), иконните бутони са поне 40×40 (`icon-btn`), малките ✕ в чиповете имат по-голяма зона за докосване (`hit-area`), „×“ на банерите/тостовете са бутони 40×40, всички иконни бутони имат `aria-label`; `DateInput` — по-широки (36/36/56 px) и по-високи полета; `min-w-0` на текстовите полета в `CategoryManager`, `BudgetModal`, `FilterBar` (§8, §15). Не е проверено на iPhone (приближаване) — за списъка на финала.
- `cd68ad2` (6-06, 4-19, В4-6) — `TransactionList.jsx`: на телефон (под `sm`, 640 px) категорията е на цял ред (до 2 реда, `line-clamp-2`), сумата — под нея, после описанието и датата, молив/кошче вдясно по 40×40 (`icon-btn`, `aria-label` с името на категорията); от 640 px нагоре — досегашното разположение (категорията с „…“, сумата вдясно). `SortButton` е извън компонента (получава `sortField`/`sortDirection`/`onSort`; −3 грешки `static-components`); „Зареди още“ се нулира до 50 при смяна на филтъра „Филтриране“ (prop `filterKey` = `JSON.stringify(activeFilters)` от `App.jsx`, сравнение при рендиране; не се нулира при добавяне/редакция/изтриване); „История (N от M)“ само когато филтърът по тип скрива част от списъка. Ръководство — секция 6.
- `0bd6924` (6-16, 4-21б, Р-24, Г-б, В4-7) — `CategoryManager`: грешката („Категория с това име вече съществува“, „Името не може да е празно“) е под реда, който се редактира или добавя (`role="alert"`), а не в края на списъка; ако редът е най-долу — списъкът се превърта до нея (`scrollIntoView`). `TransactionForm`: бутонът с профила е `min-w-0` с `truncate` на името (пълното — в `title`), заглавието е `flex-shrink-0` — дълго име вече не разширява картата и страницата (беше 582 px при 375 px екран). Напомнянето за резервно копие е „Напомняне за резервно копие“ / „Искате ли да свалите резервно копие с всички данни?“ при всеки интервал (променливата `showWeeklyBackup` не е преименувана). Махнати са мъртвите условия за „другата услуга е свързана“: изреченията „Това ще прекъсне и връзката с Облака/Google Drive (обща връзка)“ в `confirmDialog` за „Изключи Google Drive“ / „Изход от облака“ и оранжевите редове „Ще изключи и Облака/Google Drive (обща връзка)“ — Drive е свързан само със сесия от Google, Облакът — само с имейл сесия (`authSession.js`), едновременно не могат; предупреждението при свързване (`showCrossServiceWarning`) остава.
- `8635719` (4-08, 1А-14, В4-8) — нов `src/utils/money.js` (§7.18): `roundCents(x)`. `getSummary` закръглява приходите, разходите и баланса до цента (0,30 − (0,10 + 0,20) вече е 0, не −5,5e-17 → не „-0,00 EUR“ с оранжева карта); `SummaryCards` закръглява сбора на разходите за бюджетния период, сборовете по категории и лимитите преди „над лимита“ и процента (19,78 + 20,68 + 31,38 + 8,21 при лимит 80,05 вече не е „надскочен“); `useCurrency.convert`, `PendingRecurringModal` (променлива сума) и `RecurringModal` ползват `roundCents` вместо `parseFloat(x.toFixed(2))` (1,005 → 1,01; 0,03 при курс 2 → 0,02). `ChartsModal`, `excel.js` и `restoreDiff.js` не са променени — там вече има закръгляване до цента на изхода.
- `8635719` (7-11, В4-9) — липсващ или невалиден `.env` вече не дава бял екран: `supabase.js` не вика `createClient` без валидни `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` (§3, §7.4), експортира `cloudConfigured` и „празна връзка“; нов `CloudNotConfiguredNotice.jsx` в панела „Данни“ на мястото на „Google Drive“ и „Облак“ (потребителят решава вариант 1 — едно общо поле, не бутони, които показват съобщение при натискане). Текстът е на потребителя (без изречение за успокоение — по негово искане), допълнен с технически абзац за човека, който поддържа приложението (или Claude): липсва `.env` с двата реда (при Vercel — като Environment Variables на проекта), да се построи наново и да се публикува (нов deploy). Д-01 е поправена. Ръководство — секция 19.
- `e3c4e4c` (6-19, 6-19б, В4-10) — PWA: истинска 192-пикселова икона (беше копие на 512), `apple-touch-icon` 180×180, маскирана икона (83% върху небесносин фон; вариант А на потребителя), манифест с `lang: "bg"`, `id: "/"` и `purpose` на иконите; `index.html` — `type="image/png"` за иконата, `apple-touch-icon`, `theme-color`. `prebuild` (`scripts/clean-dist.mjs`) изчиства `dist` преди построяване: Vite (`emptyOutDir`) и `fs.rmSync(…, { recursive: true })` в Node 24.11 мълчаливо не изтриват нищо, когато пътят на проекта има кирилица, и старите `index-*.js` се трупаха (на този компютър 102 файла, 192 MB, `precache 111 entries (197955 KiB)` вместо 14 файла и 2,5 MB) — service worker кешира всичко от `dist`. Във Vercel (чиста среда с латински път) проблемът няма.
- `44cb06a` (6-18б, 7-11б, В4-11) — `touch-btn` (`src/index.css`, `pointer: coarse`): малките текстови бутони са поне 40 px високи (на телефон — 28 px); `.env` и `.env.*` са в `.gitignore`, нов `.env.example` (само имена и пояснения, без стойности); `.env` още се следеше от git — махането чакаше Vercel Environment Variables.
- `feb6220` (7-11б, В4-12) — `.env` е махнат от следенето на git (`git rm --cached`; файлът остава на диска); `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` са във Vercel (Production и Preview) и публикуването от git ги взема оттам.

**Остатъци — графики:**
- `6305a99` (5-9б, 5-10б, 5-12б, В2-11) — `ChartsModal.jsx`: оста X е с `interval="preserveStartEnd"` (графиката сама пропуска етикетите, които не се събират, и пази първия и последния; при 93 месеца на 375 px бяха 93 нечетливи етикета, сега 7); в двата режима „Rolling avg“ под графиката има бележка „данните започват от ММ/ГГГГ — първите N точки са занижени…“ (същото като 5-10 в „Месечна статистика“, с `getFirstMonth` от `historyNote.js`; не се показва при период 1 месец); „По категории“ и „Rolling avg → По категории“ показват един тип наведнъж — превключвател „↳ Тип: Разходи / Приходи“ (по подразбиране „Разходи“; един общ state `categoryType` за двата режима), а лимитът от 10 линии важи за избрания тип; тип без данни — „Няма разходи/приходи за показване“.
- `667a8be` (5-12в, В2-12) — `ChartsModal.jsx`: приходите по категории са в зелено-синя палитра `INCOME_COLORS` (започва със зелено), а разходите — в досегашната `COLORS` (започва с червено); нова `getLineColor` вместо двата еднакви блока за цвят (линии и легенда); „Приходи/Разходи/Баланс“ в „Общо“ и „Rolling avg Общо“ не са променени. Преди: „Заплата (приход)“ беше червена, като разходите.

**Финал (Г, част Б)** — комитът след `667a8be`: документите са сверени с кода след В2–В4 и
остатъците (този файл — §1 правило за версията, §6.5, §8, §13.3, §14, §15, §16, §17; ръководството —
версия 1.9.8, секции 6, 13 и 17), резюмето по-горе и списъкът за ръчна проверка на телефон; файловете на
одита са преместени в `docs/audit/` (решение на потребителя — вариант Б; историята в git е запазена).

**Регресии след одита (проверка 2026-12-02, `docs/audit/AUDIT_STATUS.md`):**
- `3d0a050` (Р-02) — въпросът при първо качване от устройството в авто-качването може
  да е за неотворен профил (3-08б качва във файловете на всички профили с некачени промени), а
  „Възстанови“ възстановяваше отворения и веднага записваше „отговорено“ — после авто-качването качваше
  почти празния профил върху днешното му копие. Сега „Възстанови „Име““ възстановява профила от въпроса и
  го отваря (бележка „ℹ️ Сменен е отвореният профил“), „отговорено“ се записва чак при завършено
  възстановяване, а „Качи все пак“ пита поотделно за всеки профил с копие („1 от 2“…) — §9.2.
- Р-03 (комитът след `3d0a050`) — белезите за некачени промени се махаха от localStorage още в края на
  възстановяването (`takeUnsynced`) и до отговора на „Да кача ли възстановените данни?“ живееха само в
  паметта; затворено приложение на „…е завършено“ или на въпроса ги губеше и профилът не се качваше.
  Сега те остават до отговора, а авто-качването чака (`restoreAskPendingRef`); „Не качвай“ ги маха
  (`dropUnsynced`) — §10.4.
- `3d2c2ac` (Р-01) — тихото `history.go(-N)` на затворен прозорец изтриваше записа на прозорец,
  отворен веднага след него (`go -1, push, pop null`): `history.state` ставаше `null` при отворен прозорец и
  „Назад“ напускаше приложението. `onPopState` вече вика `setTimeout(reconcile, 100)` и при прескочено
  `popstate` — §8 (`Modal.jsx`).
- `3518c96` (С-02, С-04 — прегледът на сигурността на облака, 2026-12-03) — нов `vercel.json` със защитни заглавия и CSP (§3); `ws` обновен до 8.23.1 в `package-lock.json`.
- `9f7626d` (С-01, 2026-12-03) — затворени регистрации в Supabase + подробно съобщение при опит за регистрация (`useSupabaseStorage.js`, `App.jsx`, ръководство секция 20 — след премахването на Drive секция 19); §7.5.

**Премахнат Google Drive (2026-12-03, „План за довършване“, Разговор 1):**
- `65c47ef` — изтрити `googleDrive.js`, `useGoogleDrive.js`, `crossServiceSwitch.js`, `authSession.js`;
  от `App.jsx` — панелът, прозорците („Свързването е отменено“, „Връзката с Google Drive изтече“,
  грешките), авто-качването и ръчното качване/възстановяване за Drive и смяната Облак↔Drive (≈3950 → ≈3600
  реда). Структурите „по услуга“ остават с ключа `supabase` (§9.1). Преход: `legacyGoogle.js` (§7.7; махнат на 2026-12-04) —
  записите на Drive се трият, а Google сесия се прекратява на устройството, без съобщение. Грешката от линк
  от имейл (3-14б) е в `supabaseAuth.js` (§7.5). `vercel.json` — без `googleapis.com` (§2). Ръководство
  1.9.10 — без секция „Google Drive“ (Облакът е секция 19). Затваря С-03 (Google ключът в localStorage).
  Проверено: lint 27 (23 грешки, 4 предупреждения — без нови), build, браузър при 375×812 с подменени
  отговори на Supabase (преход от Google сесия, вход, авто-качване, „Запази“, „Възстанови“, „Да кача ли…“,
  въпросът при първо качване за друг профил — Р-02, „Назад“ на „…е завършено“ и на „Ще бъдат изтрити…“,
  два прозореца един върху друг).

**Зависимости — С-04 (остатъкът) и С-04б (2026-12-03, „План за довършване“, Разговор 2, Sonnet 5.5; `npm audit` 22 → 0):**
- `2878532` (етап 1) — `npm update` по име за 15 пакета (`cross-spawn`, `postcss`, `nanoid`, `source-map-js`, `js-yaml`, `zod`,
  `fast-uri`, `terser`, `serialize-javascript`, `@humanfs/node`, `baseline-browser-mapping`, `browserslist`, `@babel/core`,
  `brace-expansion` 1.1.22/2.1.8/5.1.2, `tmp` 0.2.7); само `package-lock.json`. 22 → 7.
- `0fc1ec8` (етап 2) — `vite` 8.0.8 → 8.1.7 (`rolldown` rc.15 → 1.1.8); `package.json`: `vite` `^8.1.7`. 7 → 6.
- `4ee67bf` (етап 3) — `overrides`: `uuid` `^11.1.1` и `workbox-build` → `glob` `^15.0.0` (виж §2). 6 → 0.
- Проверка на всеки етап: `npm audit`, `npm run lint` (27, без нови), `npm run build` (бъндъл 2 460 878 B, 14 записа в кеша),
  `npm ci --dry-run`, Linux пакетите в лок-файла, dev сървър без грешки, при 375×812: „Експорт към Excel“ (файлът е прочетен в
  Node с `exceljs` и `xlsx`: листове „2026“ и „История на транзакциите“, редове „ОБЩО ЗА МЕСЕЦА“ и „БАЛАНС“ — разходи 165,5,
  приходи 1000, баланс 834,5), „Импорт от Excel“ със същия файл („Да, зареди“: 2 разхода, 1 приход) и „Месечна статистика“ → Excel.
  Етап 3: още Node тест на `exceljs` със `uuid` 11.1.1 (файл с правило, което вика `v4`, се пише и чете).
- Версията на ръководството не се вдига (няма видима промяна).

**Автоматични тестове (2026-12-03, „План за довършване“, Разговор 3, Sonnet 5.5; без промяна в `src`):**
- `3cb5350` (етап 1) — `vitest` `^5.1.2` само за разработка (иска Node `^22.12 || ^24 || >=26` и `vite` `^6.4 || ^7 || ^8` — при нас Node 24.11.1
  и `vite` 8.1.7), `vitest.config.js`, скриптове `npm test` и `npm run test:watch`; тестове за `money.js` (8) и `categoryMatch.js` (15).
  В лок-файла: 17 нови пакета и един сменен — `@jridgewell/sourcemap-codec` 1.5.5 → 1.6.0 (вътрешен за build; приложението е
  байт за байт същото). `npm audit` остава 0.
- `ecddd72` (етап 2) — `tests/backup.test.js` (43): `validateAndMigrateBackup` и `validCurrency`.
- `235cd5e` (етап 3) — `monthlyCheck.test.js` (31), `monthSums.test.js` (13), `duplicates.test.js` (10), `restoreDiff.test.js` (42).
- Проверка на всеки етап: `npm test`, `npm audit` (0), `npm run lint` (27 — 23 грешки, 4 предупреждения, без нови), `npm run build`
  (бъндъл 2 460 878 B, `index-CW-qKeg5.js` — същият хеш като без тестовете; 14 записа в кеша), `npm ci --dry-run`, Linux пакетите на
  `rolldown`, `lightningcss` и `@tailwindcss/oxide` в лок-файла, dev сървър без грешки в конзолата. Доказателство, че тестовете хващат
  грешки: във всеки етап функции са счупвани временно и тестът е падал (общо 10 счупвания; `git checkout` на файла след всяко).
- Грешки в самите функции, открити от тестовете: **няма**. Ръководството не се вдига (няма видима промяна).
- `5ddc4f5` — две малки остатъка: **С-04б-в** (`excel.js`, „Месечна статистика“ → Excel за период без нито една категория с данни:
  редът „ОБЩО“ получава формула `0` вместо `SUM(B2:B1)`, която включва самата клетка — както в основния експорт; възпроизведено с
  Node срещу стария код — формули `SUM(B2:B1)` и `SUM(B5:B4)`, след поправката `0`; с категории формулите са както преди) и **ПМ-01**
  (`ProfileModal.jsx`: предупреждението при преименуване на профил вече не съветва ръчно изтриване на файлове от Облака — в приложението
  няма такъв бутон, старите копия не пречат). Ръководството не се вдига (то вече не съветваше изтриване).
- Почистване (2026-12-04): `README.md` (беше текстът от шаблона на Vite) е заменен с кратко описание на приложението; изтрит е
  `public/icons.svg` (картина от шаблона, нито един файл не я ползва) — записите в кеша на Service Worker са **13** вместо 14 (преди
  това броят 14 в този раздел включва `icons.svg`); бъндълът е същият (`index-t7JVx5C_.js`, 2 460 825 B). `docs/audit/ПРОВЕРКА_НА_ТЕЛЕФОН.md`
  е отбелязан „ОСТАРЯЛО“ (проверката е направена; файлът се пази, препратките към него остават).
- Почистване 2 (2026-12-04): `src/utils/legacyGoogle.js` е изтрит, а в `useSupabaseStorage.js` са махнати двете му извиквания (чистенето на
  ключовете на Drive и изходът от стара Google сесия). Решение на потребителя — няма устройства с Drive/Google вход. Остава `takeCloudLinkError`
  (`supabaseAuth.js`) — нужен за линковете от имейл. Ръководството не се вдига (няма видима промяна).

**Корекции на по-старите точки в този раздел:**
- т. 32 и т. 67 — предупреждението в „Изтрий всички данни“: виж 3-03 по-горе.
- т. 52 и т. 65 — бърза транзакция след смяна на профил вече не се губи (1А-03).
- т. 53 — `reportDBError` вече се вика при провал във всички hooks (1А-04).
- т. 69 — обобщението след възстановяване изброява всички профили (2А-07).

### След одита: „Месечна проверка“ (2026-11)

Нова функция между етапи В2 и В3 на одита (виж §6.8): `f3d361c` (store
`monthly_checks`, база v10, изчисление и hook), `d690871` (прозорецът и бутонът),
`5faddd8` (автоматичната проверка при отваряне), `882b20b` (категории и профили),
`c2a973b` (резервни копия, формат 1.7), `f1b2f78` (документация, ръководство 1.9.7).

---

## 17. Бърза карта на файловете

```
scripts/clean-dist.mjs          # prebuild: изчиства dist (ръчно обхождане — rmSync не работи при кирилица в пътя)
tests/                          # автоматични тестове (Vitest) за чистите функции в src/utils — по един *.test.js на модул (§14.1)
vitest.config.js                # настройка на Vitest (среда node, tests/**/*.test.js); отделна от vite.config.js (§3)
public/                       # иконите: icon-192/512, icon-maskable-512, apple-touch-icon, favicon
src/
  App.jsx                     # контейнер: state, модали, auto-sync, възстановяване, confirmDialog
  main.jsx                    # createRoot → <ErrorBoundary><App /></ErrorBoundary>
  index.css                   # @import "tailwindcss" + фон/помощни класове; на телефон: 16 px полета, icon-btn, hit-area, touch-btn (§8)
  constants/categories.js     # DEFAULT_*_CATEGORIES, sortCategories
  hooks/
    useProfiles.js            # профили + активен профил (localStorage)
    useTransactions.js        # транзакции (мулти-профилен store, debounce save)
    useCategories.js          # категории по профил (+ saveToDB)
    useBudgets.js             # бюджетни лимити по профил
    useCurrency.js            # валута/курс по профил
    useSavedFilters.js        # запазени филтри
    useRecurring.js           # повтарящи се транзакции + getPendingDates
    useMonthlyChecks.js       # правилата на „Месечна проверка“ по профил (store monthly_checks)
    useSupabaseStorage.js     # Облак: auth (имейл/парола) + Storage качване/сваляне
  utils/
    db.js                     # IndexedDB (finance_db v10), openDB, reportDBError
    backup.js                 # exportBackup / importBackup / validateAndMigrateBackup (.json, v1.7)
    formatters.js             # дати "DD/MM/YYYY", суми, помощници за месец
    monthlyCheck.js           # „Месечна проверка“: модел, normalizeCheck, checkKey, evaluateChecks
    excel.js                  # exportToExcel / importFromExcel / exportMonthlyStatsToExcel
    supabase.js               # споделен Supabase клиент
    supabaseAuth.js           # signUp/signIn/signOut/getSession/resetPassword, takeCloudLinkError
    supabaseStorage.js        # bucket "finances-backup", именуване, upload/download
    categoryMatch.js          # категории без значение на главни/малки букви (linkCategories, sameCategory)
    historyNote.js            # месецът на най-старата транзакция (бележка в статистиката)
    monthSums.js              # суми по тип/категория/месец с едно обхождане (Excel, „Месечна статистика“)
    fileName.js               # име на профила в името на файл (sanitizeFileName, profileFileSuffix)
    duplicates.js             # вероятни дубликати при импорт/копиране от друг профил (splitDuplicates)
    restoreDiff.js            # разликите за „Ще бъдат изтрити или променени данни“
    storageInfo.js            # постоянно хранилище и заето място
    money.js                  # roundCents — закръгляне до цента (сборове, лимити, превалутиране)
    modalStack.js             # стекът на отворените прозорци (Escape/„Назад“ за най-горния; hasOpenModal за „Обнови“)
  components/                 # виж таблицата в §8 (вкл. Modal — общата рамка на прозорците, ErrorBoundary, RestoreLossModal, CloudNotConfiguredNotice)
```
