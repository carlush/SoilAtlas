# SoilAtlas (Почвовед) — Дизайн-система (`v1.1.0`)

**Эстетика:** Контрастный технический минимализм в духе *Teenage Engineering / Linear / Nothing* — чистая модульная сетка, `1px`-обводки без размытых теней, табличные числа (`tabular-nums`), авторская векторная приборная графика и полное отсутствие эмодзи.

---

## 1. Цветовая палитра (HEX и CSS-переменные)

Источник токенов приложения: [`app/src/styles/tokens.css`](app/src/styles/tokens.css) + [`app/tailwind.config.js`](app/tailwind.config.js).
Переключение темы управляется атрибутом `html[data-theme="light" | "dark"]`.

### 1.1. Поверхности, текст, границы и акценты

| Роль / Токен Tailwind | CSS-переменная | Светлая тема (`light`) | Тёмная тема (`dark`) | Печать (`@media print`) |
| --- | --- | --- | --- | --- |
| Фон экрана (`bg-paper`) | `--bg-paper` | `#F8F8F6` | `#0C0D0C` | `#FFFFFF` |
| Карточка / панель (`bg-card`) | `--bg-card` | `#FFFFFF` | `#151716` | `#FFFFFF` |
| Утопленный блок (`bg-recessed`) | `--bg-recessed` | `#EFEFED` | `#1D201E` | `#F4F4F2` |
| Основной текст (`text-ink-primary`) | `--ink-primary` | `#111211` | `#F4F5F4` | `#111211` |
| Вторичный текст (`text-ink-secondary`) | `--ink-secondary` | `#4D5350` | `#9CA39F` | `#4D5350` |
| Приглушённый / подписи (`text-ink-muted`) | `--ink-muted` | `#78807C` | `#727975` | `#78807C` |
| Текст на зелёном CTA (`text-ink-onPine`) | `--ink-on-pine` | `#FFFFFF` | `#08110B` | `#FFFFFF` |
| Граница сетки (`border-hairline`) | `--border-hairline` | `#E4E4E0` | `#282B29` | `#D4D4D0` |
| Главный акцент (`pine`) | `--accent-pine` | `#16A34A` | `#22C55E` | `#16A34A` |
| Охра / внимание (`ochre`) | `--accent-ochre` | `#F59E0B` | `#FBBF24` | `#D97706` |
| Терракота / риск (`terracotta`) | `--accent-terracotta` | `#EF4444` | `#F87171` | `#DC2626` |

### 1.2. Статусные бейджи (`StatusBadge`)

| Состояние (`tone`) | Светлая тема (`text` / `bg`) | Тёмная тема (`text` / `bg`) | Обводка (`border`) |
| --- | --- | --- | --- |
| `ok` (Норма / Оптимум) | `#16A34A` / `rgba(34, 197, 94, 0.14)` | `#34D399` / `rgba(34, 197, 94, 0.16)` | `color-mix(in srgb, var(--status-ok) 32%, transparent)` |
| `warn` (Внимание / Риск смыва) | `#D97706` / `rgba(245, 158, 11, 0.16)` | `#FBBF24` / `rgba(245, 158, 11, 0.18)` | `color-mix(in srgb, var(--status-warn) 34%, transparent)` |
| `danger` (Критический риск) | `#DC2626` / `rgba(239, 68, 68, 0.14)` | `#F87171` / `rgba(239, 68, 68, 0.18)` | `color-mix(in srgb, var(--status-danger) 32%, transparent)` |
| `pine` (Активный акцент) | `#FFFFFF` / `#16A34A` | `#08110B` / `#22C55E` | `var(--accent-pine)` |
| `neutral` (Метаданные / Движок) | `#4D5350` / `#EFEFED` | `#9CA39F` / `#1D201E` | `var(--border-hairline)` |

### 1.3. Лендинг (`landing/index.html`) и QR-код (`qr-code.png`)

- **Палитра лендинга (dark-first):** `--bg: #0C0D0C`, `--card: #151716`, `--recessed: #1D201E`, `--border: #282B29`, `--ink: #F4F5F4`, `--muted: #9CA39F`, `--dim: #727975`, `--green: #22C55E`, `--on-green: #08110B`, подложка QR `--paper: #F8F8F6`.
- **Палитра `qr-code.png` (800×800 px, коррекция ошибок `H`):** фон `#F8F8F6`, модули `#0C0D0C`, внутренние маркеры поиска `#15803D`, угловые направляющие и нижний индикатор `#22C55E`, рамка `#E4E4E0`.
- **Почвенные горизонты (базовые цвета разрезов):** `A0 #4E4436`, `A1 #282420` / `#2C2722` / `#3B342D`, `A2 #9A9284`, `B #735338`, `C #B1966C`, `G #5B6765`.
- **Карта Leaflet (`AtlasPage`):** тёмная схема OSM инвертируется классом `.osm-dark-tiles` (`invert(100%) hue-rotate(180deg) brightness(92%) contrast(88%)`); маркеры точек: оптимум `#22C55E` (текст `#08110B`), внимание `#F59E0B` (`#08110B`), риск `#EF4444` (`#FFFFFF`), нейтральный/щелочной pH `#38BDF8` (`#08110B`).

---

## 2. Типографика

Шрифты подключаются через Google Fonts (`app/index.html` и `landing/index.html`) и кэшируются PWA (`soilatlas-fonts-v1`):

| Назначение | Семейство (`fontFamily`) | Веса (`font-weight`) | Параметры и классы |
| --- | --- | --- | --- |
| Интерфейс, заголовки, текст | `'Golos Text', system-ui, -apple-system, sans-serif` | `400`, `500`, `600`, `700` | Для `h1–h3` и `.font-display`: `letter-spacing: -0.02em` |
| Цифры, координаты, формулы, бэджи | `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` | `400`, `500`, `600`, `700` | Обязательно `font-variant-numeric: tabular-nums` (`.tabular-mono`) |

### Типографская шкала

- **Hero заголовки лендинга (`h1`):** `clamp(34px, 5.2vw, 54px)`, `line-height: 1.06`, `letter-spacing: -0.025em`.
- **Заголовки экранов (`h1`):** `text-2xl` (`24px`) → `sm:text-3xl` (`30px`), `font-bold`.
- **Заголовки карточек проб / секций (`h2`):** `text-xl` (`20px`) – `text-2xl` (`24px`), `font-bold`.
- **Крупные KPI-метрики (`pH`, `гумус`, `USLE`):** `text-2xl` (`24px`) – `text-4xl` (`36px`), `font-bold`, `.tabular-mono`.
- **Надзаголовочная строка (`.specimen-line`):** `11px` (`0.6875rem`), `line-height: 1.3`, `letter-spacing: 0.05em`, `uppercase`, `color: var(--ink-muted)`, `JetBrains Mono`.
- **Микро-лейблы форм и приборов:** `10px`, `uppercase`, `tracking-[0.06em]` – `tracking-[0.08em]`, `JetBrains Mono`.
- **Основной текст и описания:** `12px` (`text-xs`) – `14px` (`text-sm`), `line-height: 1.5` (`leading-relaxed`).

---

## 3. Геометрия, границы, отступы и брейкпоинты

### 3.1. Скругления и тени

- **Запрет теней:** В проекте глобально зафиксирован стиль без `shadow-lg` / `drop-shadow` (`boxShadow: { none: 'none' }`). Иерархия поверхностей строится только через контраст фонов (`paper` → `card` → `recessed`) и обводку **`1px solid var(--border-hairline)`**.
- **Скругления (`border-radius`):**
  - `rounded-instrument`: **`6px`** (инпуты, кнопки, вложенные панели приборов, карточки `.atlas-recessed`)
  - `rounded-badge`: **`6px`** (компактные кнопки действий и индикаторы)
  - `rounded-sheet`: **`8px`** (основные карточки `.atlas-surface`, модальные окна, боковые меню и выдвижные шторки; на мобильных bottom-sheet `rounded-t-sheet`)
  - `rounded-full`: **`9999px`** (фильтры-пилюли, статусные бейджи `StatusBadge`, круглые кнопки `(?)`)
  - Внутренние микро-чипы: `rounded-[4px]` / `rounded-[5px]`

### 3.2. Отступы, зоны нажатия и Safe Area

- **Минимальная высота тач-таргетов (Android / мобильный веб):** `min-h-[40px]` – `min-h-[48px]` (`44px` для основных кнопок и полей ввода; `46px` для центральной зелёной кнопки `+` в `MobileBottomNav`).
- **Макет страницы:** `max-w-6xl` (`1152px`), отступы контента `px-3 py-4 sm:px-6 sm:py-6`; на десктопе слева фиксированный сайдбар `w-[272px]`. На лендинге `.container`: `max-width: 1120px`, `padding: 0 20px`.
- **Safe Area Android / iOS:** переменные `--safe-top`, `--safe-bottom`, `--safe-left`, `--safe-right` (`env(safe-area-inset-*, 0px)`) применяются в `TopHeader`, `MobileBottomNav` и `main` (`padding-bottom: calc(5.5rem + var(--safe-bottom))`).
- **Скроллбар:** `width: 6px; height: 6px;`, трек `var(--bg-paper)`, ползунок `var(--border-hairline)` (`border-radius: 3px`).

### 3.3. Брейкпоинты

- **Tailwind в `/app`:** стандартная сетка `sm` (`640px`), `md` (`768px`), `lg` (`1024px` — переключение между `MobileBottomNav` и `DesktopSidebar`), `xl` (`1280px`).
- **Адаптивные брейкпоинты лендинга (`/landing/index.html`):** `960px` (4 → 2 колонки возможностей), `860px` (Hero 2 → 1 колонка), `820px` (установка + QR), `560px` / `520px` / `440px` (одноколоночная мобильная сетка).

---

## 4. Иконки и кастомная графика

### 4.1. Библиотека иконок

- **Пакет:** `lucide-react` (`^0.468.0`).
- **Толщина линий (`strokeWidth`):** базовая **`1.5` – `1.75`**, для акцентных CTA / активных вкладок **`2` – `2.25`**.
- **Размеры:** `12px–14px` в строках метаданных и инлайновых кнопках, `15px–18px` в кнопках/шапке, `20px–22px` в мобильной навигации.
- **Эмодзи:** строго запрещены во всех интерфейсах, кнопках и документации.

### 4.2. Кастомная авторская графика и визуализации

- **Логотип (`AtlasEmblem`):** `36×36` геометрический SVG-знак почвенных горизонтов с зелёной точкой-репером (`--accent-pine`).
- **Разрез профиля (`SoilProfileCutaway`):** интерактивный SVG `280×360` с миллиметровой линейкой глубин (`0–120+ см`), кривыми Безье границ горизонтов и процедурными SVG-паттернами (`roots`, `humus`, `podzol`, `clay`, `parent`, `gley`).
- **Полевой уклономер (`FieldClinometer`):** круговой SVG-инструмент `0°–45°` с поддержкой тач-перетаскивания и `DeviceOrientationEvent`.
- **Нониусная шкала pH (`VernierPhScale`):** тактильная шкала с рисками и цветовой градацией кислотности вместо `<input type="range">`.
- **Шнур по Качинскому (`KachinskyRibbonPicker`):** визуальный прибор выбора гранулометрического состава (песок → глина) с тактильными SVG-состояниями шнура и шарика вместо `<select>`.
- **Сканер почвы (`SoilLensScanner`):** видоискатель `4:3` с сеткой третей, зелёной рамкой прицела с уголками, полосой эталонов Munsell (`10YR 2/1` … `5GY 4/1`) и живой анимацией сканирования.
- **Аналитика (`PassportPage`):** гистограммы `Recharts` (`BarChart` с кастомными подсказками в токенах `--bg-card` и `--border-hairline`).
- **Интерактивный разрез на лендинге:** упрощённый SVG `210×250` с переключением 3 эталонных разрезов п. Самарский.

---

## 5. Карта экранов, модалок и компонентов

### 5.1. Оболочка и навигация

| Модуль | Назначение | Путь к файлу |
| --- | --- | --- |
| Точка входа и маршрутизация, стек Назад | Корневой контроллер вкладок, тоста выхода и автообновления | `app/src/App.tsx` |
| Адаптивная оболочка | Связывает сайдбар/шапку/нижнее меню, `ScreenHintBanner` и переходы | `app/src/components/layout/AppShell.tsx` |
| Верхняя панель | Выбор полигона, профиль с уровнем опыта, меню `?`, смена темы | `app/src/components/layout/TopHeader.tsx` |
| Боковое меню (Desktop `>=1024px`) | Постоянная навигация и карточка активного участка | `app/src/components/layout/DesktopSidebar.tsx` |
| Нижняя панель (Mobile `<1024px`) | 4 вкладки + центральная зелёная кнопка `+` | `app/src/components/layout/MobileBottomNav.tsx` |

### 5.2. Основные экраны (`/app`)

| Экран | Назначение | Путь к файлу |
| --- | --- | --- |
| Авторизация (Android APK) | Вход и регистрация по Email + Пароль (Supabase Auth), выбор уровня | `app/src/components/auth/AuthScreen.tsx` |
| Журнал полей (`journal`) | KPI полигона, фильтры, кликабельные карточки проб или пустая заглушка | `app/src/pages/JournalPage.tsx` |
| Карта атласа (`atlas`) | Интерактивная карта Leaflet (схема/спутник/топо), слои бонитет/pH/USLE | `app/src/pages/AtlasPage.tsx` |
| Новая проба и ИИ-сканер (`capture`) | Съёмка/анализ фото, авто-GPS, pH, Качинский, научный блок горизонтов | `app/src/pages/CaptureSamplePage.tsx` |
| Полевые приборы (`instruments`) | Уклономер + USLE, определитель Докучаева, NPK/CaCO₃, справочник | `app/src/pages/InstrumentsPage.tsx` |
| Паспорт и камеральный режим (`passport`) | Графики Recharts, чат с фото «Цифровой почвовед», Excel/PDF, настройки Supabase/ИИ | `app/src/pages/PassportPage.tsx` |

### 5.3. Модальные окна, шторки, оверлеи и ключевые виджеты

| Компонент | Назначение и поведение (включая стек «Назад») | Путь к файлу |
| --- | --- | --- |
| Обязательное обновление APK | Блокирующая модалка без кнопки закрытия (`Releases API`) | `app/src/components/system/ForceUpdateModal.tsx` |
| Мастер настройки (4 шага) | Выбор уровня, API-ключ/офлайн, памятка съёмки, запуск тура | `app/src/components/help/OnboardingWizard.tsx` |
| Интерактивный тур (6 шагов) | Пошаговая подсветка ключевых кнопок интерфейса | `app/src/components/help/GuidedTourOverlay.tsx` |
| Гайд «Как подключить ИИ» | 3 варианта (Офлайн TF.js, ProxyAPI/VseGPT/OpenRouter без VPN, Gemini) | `app/src/components/help/ApiKeyGuideModal.tsx` |
| Контекстная подсказка `(?)` | Поповер с объяснением термина, проверкой в поле и влиянием | `app/src/components/help/HelpTip.tsx` |
| Баннер подсказки экрана | Скрываемая подсказка вверху экрана для «Новичка» и «Любителя» | `app/src/components/help/ScreenHintBanner.tsx` |
| ИИ-сканер образца | Камера/загрузка фото, TF.js + Vision AI, «Разбор ИИ-почвоведа» | `app/src/components/scanner/SoilLensScanner.tsx` |
| Шторка пробы (в Журнале) | Детальный разбор разреза, pH, морфологии и переход в приборы | `app/src/pages/JournalPage.tsx` |
| Шторка точки (на Карте) | Bottom-sheet выбранного пина на карте | `app/src/pages/AtlasPage.tsx` |
| Модалка нового полигона | Создание нового полевого участка из шапки `TopHeader` | `app/src/components/layout/TopHeader.tsx` |
| Выбор точки на карте | Встроенный пикер координат на странице создания пробы | `app/src/components/map/MiniPinMap.tsx` |
| Справочник почвоведа | Единицы площади/удобрений, уксусная проба, таблица Качинского | `app/src/components/instruments/FieldHandbookPanel.tsx` |
| Брендовые примитивы | `AtlasEmblem` и `StatusBadge` | `app/src/components/brand/AtlasEmblem.tsx`, `app/src/components/brand/StatusBadge.tsx` |
| Промо-лендинг (GitHub Pages `/`) | Hero, 4 фичи, установка Android за 3 шага, QR-код | `landing/index.html` |
