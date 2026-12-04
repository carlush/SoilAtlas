# Почвовед (SoilAtlas)

Информационная система полевого мониторинга плодородия почв: от закладки разреза и анализа фото в поле до расчёта водной эрозии (USLE), норм удобрений/известкования и выгрузки «Агрохимического паспорта».

## Быстрый старт и презентация

<p align="left">
  <img src="./qr-code.png" alt="QR-код для открытия SoilAtlas на телефоне" width="180" />
</p>

Наведите камеру телефона на QR-код, чтобы сразу скачать актуальный Android APK (`SoilAtlas-latest.apk`, текущая версия `v1.3.1`):

- **Лендинг и быстрый вход:** https://carlush.github.io/SoilAtlas/
- **Веб-версия (PWA):** https://carlush.github.io/SoilAtlas/app/
- **Скачать Android `.apk` (`v1.3.1`, всегда свежий релиз):** https://github.com/carlush/SoilAtlas/releases/latest/download/SoilAtlas-latest.apk
- **Репозиторий:** https://github.com/carlush/SoilAtlas

## Как подключить ИИ (и работать без VPN)

### Вариант 1 — Без ключа и без VPN (рекомендуется для старта)
Ничего вводить не нужно. Встроенная нейросеть **TensorFlow.js** (анализ фото почвы и оттенков Munsell), все научные формулы и локальный почвовед-эксперт работают **полностью офлайн** прямо на устройстве.

### Вариант 2 — Облачный ИИ в РФ без VPN (OpenAI-совместимые сервисы и OpenRouter)
- **Российские прокси-сервисы (работают без VPN):** например, [ProxyAPI](https://proxyapi.ru) или [VseGPT](https://vsegpt.ru). Зарегистрируйтесь, создайте API-ключ, в приложении выберите провайдер **OpenAI API / РФ**, вставьте ключ, укажите Base URL сервиса (`https://api.proxyapi.ru/openai/v1` или `https://api.vsegpt.ru/v1`) и модель (`gpt-4o-mini` или `google/gemini-2.5-flash`).
- **OpenRouter:** откройте https://openrouter.ai/keys, создайте ключ (`sk-or-v1-...`), выберите провайдер **OpenRouter** и вставьте ключ — модель `google/gemini-2.5-flash` подставится автоматически.

### Вариант 3 — Google Gemini напрямую (бесплатный лимит, нужен VPN)
Откройте https://aistudio.google.com/apikey, нажмите **«Create API key»**, скопируйте ключ (`AIza...`), выберите провайдер **Google Gemini** и сохраните настройки.

> **Безопасность:** API-ключ хранится **только локально** на вашем устройстве и не передаётся третьим лицам.

## Архитектура монорепозитория

- `/app` — Local-First PWA + Android-приложение (React 18, TypeScript, Vite, Tailwind CSS, Dexie.js IndexedDB, Leaflet, Recharts, SheetJS, TensorFlow.js, Capacitor Android)
- `/server` — сервер синхронизации и JWT-авторизации (ASP.NET Core .NET 8 + EF Core + SQLite)
- `/landing` — промо-лендинг для корня GitHub Pages (`/`)
- `/qr-code.png` — рабочий QR-код (коррекция ошибок `H`) со ссылкой на прямую загрузку `SoilAtlas-latest.apk`
- `/.github/workflows` — CI/CD автоматической сборки `SoilAtlas-latest.apk` / `SoilAtlas-v1.3.1.apk` и деплоя GitHub Pages

## Научная и учебная база

МОУ «Самарская СОШ» (Тульская область, Куркинский муниципальный округ, п. Самарский).
Авторы: М. А. Морозов, Д. Н. Самсонова. Руководитель: К. А. Дудина.

## Локальный запуск

### Веб-приложение (`/app`)

```bash
cd app
npm install
npm run dev
```

### Сервер синхронизации (`/server`)

```bash
cd server
dotnet run
```
