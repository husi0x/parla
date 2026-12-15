# LINGO 2.0 — GitHub & Open-Source Research (`RESEARCH.md`)

> Дата исследования: 15 декабря 2026  
> Цель: изучить архитектуру, активность, лицензии и безопасность ключевых open-source проектов для языкового обучения и сформировать инженерные рекомендации для LINGO 2.0 без нарушения лицензий.

---

## 1. Анализ целевых репозиториев

| Репозиторий | Звёзды | Стек | Последний push | Лицензия | Можно копировать код? | Ключевые идеи для LINGO 2.0 |
|---|---:|---|---|---|---|---|
| [`ArtCC/freelingo`](https://github.com/ArtCC/freelingo) | 368 | Next.js 16 + Python 3.14 + Docker | 2026-12-10 | **AGPL-3.0** + Commercial | **Нет** (copyleft AGPL-3.0) | Структурированный CEFR A1–C2 план, адаптивный placement test, ИИ-собеседник (Lingu), раздельное хранение уроков и прогресса |
| [`affromero/Sotto`](https://github.com/affromero/Sotto) | 44 | TypeScript + Docker + Caddyfile | 2026-12-15 | **PolyForm Noncommercial** (`NOASSERTION`) | **Нет** (не OSI, source-available) | Персонализация CEFR-курса под интересы пользователя, BYOK-архитектура, self-host с Caddyfile, адаптивный listening & speaking |
| [`pstepanovum/Cadence`](https://github.com/pstepanovum/Cadence) | 18 | Next.js 16 + React 19 + Python services | 2026-12-14 | **MIT** | Да (с сохранением copyright notice), но пишем свою чистую реализацию | Направленные speaking-модули, честное разделение текстовой оценки и реальной оценки речи/фонем, структурированные диалоги |
| [`heuwels/lector`](https://github.com/heuwels/lector) | 64 | TypeScript (Next.js) + SQLite | 2026-12-09 | **AGPL-3.0** | **Нет** (copyleft AGPL-3.0) | Чтение с click-to-translate, автоматический mining лексики в cloze SRS, локальный словарь без обязательного LLM на каждый клик |
| [`open-spaced-repetition/ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs) | 921 | TypeScript (ESM/CJS/UMD) | 2026-12-15 | **MIT** | **Да — подключаем как npm-зависимость** | Официальный планировщик FSRS (поддержка FSRS-3..7): Stability, Difficulty, Retrievability, ReviewLog для оптимизации |

---

## 2. Дополнительные open-source проекты по направлениям

### 2.1 Spaced Repetition & Memory Modeling
- **`open-spaced-repetition/ts-fsrs`** (MIT, активно поддерживается) — индустриальный стандарт FSRS на TypeScript. Существенно превосходит классический SM-2 за счёт модели DSR (Difficulty, Stability, Retrievability) и логов повторений.
- **`duolingo/halflife-regression`** (MIT, Python, 590 звёзд) — референс моделирования забывания слов с учётом лексических признаков и истории ошибок.

### 2.2 Knowledge Tracing & Adaptive Learning
- **`CAHLR/pyBKT`** (MIT, Python) — эталонная реализация Bayesian Knowledge Tracing (BKT). Для веб-приложения на TypeScript оптимально реализовать лёгкий, проверяемый BKT/IRT-слой прямо в TypeScript поверх базы Prisma: отслеживать вероятность освоения `pKnown` для каждого навыка (`grammar`, `vocabulary`, `reading`, `listening`, `writing`, `speaking`) и каждой грамматической темы.
- **Трёхуровневая архитектура адаптивного обучения** (современный паттерн open-source EdTech):
  1. **Curriculum DAG (уровень программы):** CEFR A0–C1 → Разделы → Уроки с явными `prerequisites`, учебными целями и критериями прохождения.
  2. **Skill & Concept Mastery (Knowledge Tracing):** раздельная оценка навыков + учёт истории ошибок по конкретным темам.
  3. **Item-level Memory (FSRS):** интервальное повторение слов, коллокаций и исправленных ошибок через `ts-fsrs`.

### 2.3 Reading, Listening & Vocabulary Mining
- **`LuteOrg/lute-v3`** (MIT, Python, 1666 звёзд) — чтение текстов с отслеживанием статусов слов (unknown → learning → known). Вдохновляет автоматическое добавление слов из уроков и диалогов в личный словарь FSRS.
- **`LibreLingo/LibreLingo`** (AGPL-3.0, 2633 звезды — не копируем код) — демонстрирует декларативное описание курса в структурированных JSON/YAML-модулях с валидацией.

### 2.4 Speaking & Listening (без платных подписок)
- **Web Speech API (`SpeechRecognition` / `SpeechSynthesis`)** — встроен в Chromium/Edge/Safari, не требует платных ключей, обеспечивает голосовой ввод и озвучивание реплик в браузере с нулевой задержкой.
- **Edge Neural TTS (`edge-tts` / `msedge-tts`)** — бесплатные нейронные голоса (en-US, en-GB, es-ES, es-MX) с управлением скоростью (`rate`) для качественного аудирования и режима shadowing. В LINGO 2.0 используем гибрид: серверный бесплатный Neural TTS endpoint (с кэшированием) + мгновенный fallback на браузерный `SpeechSynthesis`, чтобы звук работал всегда, даже оффлайн.
- **Важный принцип честности оценки речи:** Web Speech API / Whisper возвращают транскрипт, а не акустическую оценку фонем. Поэтому в LINGO 2.0 система **не выдаёт текстовую проверку за оценку произношения**: для Speaking-заданий мы явно разделяем:
  - *Речевой ввод (ASR-транскрипт)* → оцениваем грамматику, лексику, связность, беглость ответа и соответствие ситуации;
  - *Shadowing & Аудирование* → пользователь записывает свой голос (`MediaRecorder`), прослушивает себя рядом с эталоном (A/B сравнение) и отмечает субъективную уверенность + покрытие ключевых слов из ASR, без «фейковых» баллов за акцент.

---

## 3. Безопасность и лицензионная гигиена

1. **Лицензии:** Никакого копирования кода из AGPL-3.0 (`freelingo`, `lector`, `LibreLingo`) и PolyForm Noncommercial (`Sotto`). Весь код LINGO 2.0 пишется с нуля. Используем только MIT/Apache-2.0 зависимости (`next`, `prisma`, `ts-fsrs`, `zod`, `bcryptjs`, `lucide-react`, `openai`).
2. **Секреты:** API-ключи загружаются строго из переменных окружения (`.env`, добавлен в `.gitignore`), никогда не передаются в клиентский бандл и не коммитятся в репозиторий.
3. **Многопользовательская изоляция:** Каждый API-роут проверяет криптографически подписанную HttpOnly-сессию (`SameSite=Lax`, `Secure` в prod) и фильтрует все SQL/Prisma-запросы строго по `userId` текущего пользователя.
4. **Защита от инъекций и невалидного AI-вывода:** Все ответы LLM парсятся и валидируются строгими `zod`-схемами. При ошибке валидации выполняется автоматический retry или детерминированный fallback из структурированного банка упражнений, чтобы урок никогда не ломался.
5. **Приглашения:** Регистрация возможна только по валидному invite-коду с ограничением числа использований и сроком действия.

---

## 4. Итоговые рекомендации для LINGO 2.0

- **Стек:** Next.js (App Router) + TypeScript + Tailwind CSS + Prisma + PostgreSQL 17 (через Docker Compose) + `ts-fsrs` + `zod` + OpenAI-compatible SDK (DeepSeek / BYOK).
- **Вертикальный срез сначала:** сначала полностью доводим до идеала вертикаль **English** (invite-регистрация → адаптивный Placement Test → CEFR A0–C1 Curriculum → AI Lesson Engine с сохранением в БД → 9 типов интерактивных упражнений с разбором ошибок на русском → прогресс → следующий урок), затем подключаем **Speaking & Listening** (диалоги, shadowing, TTS/STT), **FSRS Vocabulary & Tutor Memory**, **Español (A0–C1)** и **PWA + VPS деплой**.
