# Почвовед (SoilAtlas)

Информационная система полевого мониторинга плодородия почв: от закладки разреза и анализа фото в поле до расчёта водной эрозии (USLE), норм удобрений/известкования и выгрузки «Агрохимического паспорта».

- **Репозиторий:** https://github.com/carlush/SoilAtlas
- **Промо-сайт (GitHub Pages):** https://carlush.github.io/SoilAtlas/
- **Веб-версия (PWA):** https://carlush.github.io/SoilAtlas/app/
- **Релизы Android (`.apk`):** https://github.com/carlush/SoilAtlas/releases/latest

## Архитектура монорепозитория

- `/app` — Local-First PWA + Android-приложение (React 18, TypeScript, Vite, Tailwind CSS, Dexie.js IndexedDB, Leaflet, Recharts, SheetJS, Capacitor Android)
- `/server` — сервер синхронизации и прокси ИИ (ASP.NET Core .NET 8 + EF Core + SQLite)
- `/landing` — промо-сайт для GitHub Pages
- `/.github/workflows` — CI/CD автоматической сборки `SoilAtlas-v1.0.0.apk` и деплоя GitHub Pages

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
