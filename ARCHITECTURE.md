# LINGO 2.0 — Техническая архитектура (`ARCHITECTURE.md`)

## 1. Обзор системы

**LINGO 2.0** — персональная веб-платформа (PWA) для системного изучения английского и испанского языков для двух независимых пользователей с архитектурой, готовой к дальнейшему масштабированию.

### Технологический стек
- **Frontend & Backend:** Next.js 15/16 (App Router, Server Actions / Route Handlers), React 19, TypeScript (strict).
- **UI & Styling:** Tailwind CSS v4, минималистичная светлая/тёмная палитра без визуального шума, адаптивность под мобильные экраны (PWA manifest + service worker).
- **База данных:** PostgreSQL 17 + Prisma ORM (с Docker Compose для локального запуска и продакшена).
- **AI Engine:** OpenAI-compatible SDK (DeepSeek / любой OpenAI-compatible endpoint через `AI_BASE_URL` и `AI_API_KEY`), строгая JSON-валидация через `zod`.
- **Spaced Repetition:** `ts-fsrs` (FSRS-5/6).
- **Speech & Audio:**
  - TTS: серверный бесплатный Neural TTS (Edge TTS с кэшированием) + автоматический браузерный fallback (`window.speechSynthesis`).
  - STT: браузерный `Web Speech API` (`SpeechRecognition`) + запись аудио через `MediaRecorder` для самопроверки в режиме shadowing (без фейковой оценки произношения по тексту).
- **Авторизация:** Invite-only регистрация, хэширование паролей (`bcryptjs`), серверные сессии в БД (`Session` table) с `HttpOnly`, `SameSite=Lax`, `Secure` cookie.

---

## 2. Доменная модель (PostgreSQL / Prisma)

```
User (1) ──< Session
  │
  ├──< UserLanguageProfile (language: EN | ES, overallCefr, active, dailyGoalMin)
  │       ├──< SkillAssessment (skill: GRAMMAR|VOCABULARY|READING|LISTENING|WRITING|SPEAKING, cefrLevel, score, confidence, assessedAt)
  │       ├──< PlacementSession (status, currentDifficulty, responsesJson, completedAt)
  │       ├──< UserLessonProgress (lessonCode, status: LOCKED|AVAILABLE|IN_PROGRESS|COMPLETED, score, attempts, completedAt)
  │       ├──< GeneratedLesson (lessonCode, payloadJson, promptContextJson, createdAt)
  │       ├──< ExerciseAttempt (lessonCode, exerciseId, exerciseType, userAnswer, isCorrect, score, feedbackRu, errorCategory)
  │       ├──< VocabItem (term, translationRu, exampleSentence, partOfSpeech, isCollocation, fsrsStateJson, dueAt, stability, difficulty, reps, lapses, state)
  │       │       └──< VocabReviewLog (rating, state, dueAt, reviewedAt)
  │       ├──< ErrorLog (category, topic, userInput, expectedInput, explanationRu, resolvedCount, createdAt)
  │       ├──< TutorMemory (key, summary, category, updatedAt)
  │       └──< SpeakingSession (mode: DIALOGUE|SHADOWING|FREE_TALK, scenario, transcriptJson, feedbackJson, createdAt)
  │
InviteCode (code, maxUses, usedCount, expiresAt, createdById)
```

---

## 3. Ключевые модули

### 3.1 Auth & Multi-User Isolation (`src/lib/auth.ts`)
- Invite-код проверяется при регистрации (`POST /api/auth/register`).
- В seed создаются начальные invite-коды (для двух первых пользователей + возможность создавать новые в Settings).
- Все API-маршруты используют helper `requireUser()`, который читает cookie `lingo_session`, валидирует токен (SHA-256 хэш токена в БД) и возвращает `User`.
- Данные каждого пользователя строго изолированы по `userId` и `profileId` (`UserLanguageProfile`).

### 3.2 Adaptive Placement Test Engine (`src/lib/placement/`)
- Поддерживает English (`EN`) и Español (`ES`).
- 6 независимых блоков навыков:
  1. **Grammar** (адаптивный CAT-алгоритм: начинает с B1, при правильном ответе шаг вверх до C1, при ошибке шаг вниз до A0/A1).
  2. **Vocabulary** (адаптивный тест на активное и пассивное знание слов и коллокаций).
  3. **Reading** (короткие аутентичные тексты по уровню с вопросами на понимание).
  4. **Listening** (аудио-реплики через TTS с вопросами на понимание естественной речи).
  5. **Writing** (короткий письменный ответ, проверяемый DeepSeek по рубрике CEFR).
  6. **Speaking** (честный голосовой блок: пользователь отвечает голосом через микрофон/Web Speech API; при отсутствии микрофона блок помечается как `UNASSESSED` / откладывается — **письменный текст никогда не выдаётся за оценку разговорной речи**).
- Итог: отдельный уровень CEFR (`A0`, `A1`, `A2`, `B1`, `B2`, `C1`) для каждого навыка, сохраняемый в `SkillAssessment`, и персональный профиль обучения (например, сильный Reading B2 + слабый Speaking A2 → акцент на speaking/listening).

### 3.3 Curriculum Engine (`src/lib/curriculum/`)
- Детерминированная, проверяемая программа **A0 → A1 → A2 → B1 → B2 → C1** для **English** и **Español**.
- Каждый уровень разбит на разделы (`Unit`), каждый раздел — на уроки (`LessonSpec`).
- Каждый `LessonSpec` содержит:
  - `code` (например, `EN-B1-U1-L1`), `cefrLevel`, `unitTitle`, `title`, `orderIndex`
  - `objective` (учебная цель)
  - `grammarTopic` (грамматическая тема)
  - `targetVocabulary` (целевые слова и устойчивые выражения с переводом)
  - `prerequisites` (коды требуемых уроков)
  - `exerciseBlueprint` (типы упражнений в уроке)
  - `masteryThreshold` (например, 75% для прохождения)
- **Персональный маршрут:** уроки ниже определённого стартового уровня пользователя помечаются как `COMPLETED` (или `SKIPPED_BY_PLACEMENT` с возможностью повторить), а стартовая точка ставится на актуальный уровень с приоритетом слабых навыков.

### 3.4 AI Lesson Engine (`src/lib/ai/`)
- Вызывает LLM через OpenAI-compatible API (`AI_BASE_URL`) с системным контекстом конкретного `LessonSpec` + персональным контекстом пользователя:
  - профильные уровни навыков (`SkillAssessment`);
  - последние 10 неразрешённых ошибок (`ErrorLog`);
  - освоенные темы (`UserLessonProgress`);
  - слабые слова из словаря (`VocabItem` с высокой difficulty / lapses);
  - заметки преподавателя (`TutorMemory`).
- Генерирует структурированный JSON урока (теория на русском + 6–8 интерактивных упражнений разных типов + новые слова/коллокации).
- Валидирует ответ через `zod` (`GeneratedLessonSchema`) и сохраняет в `GeneratedLesson` в PostgreSQL.
- Имеет детерминированный fallback-генератор на случай сетевой недоступности LLM.

### 3.5 Interactive Learning (`src/components/exercises/`)
9 отдельных интерактивных компонентов:
1. `MultipleChoiceExercise`
2. `FillBlankExercise`
3. `SentenceBuildExercise` (сборка предложения из токенов)
4. `TranslationExercise` (проверка с AI-оценкой смысловой эквивалентности)
5. `ListeningExercise` (аудио с переключением скорости 0.75x / 1.0x / 1.15x + скрываемый транскрипт)
6. `ReadingExercise` (текст + вопросы + клик по слову для добавления в словарь)
7. `WritingExercise` (свободный ответ + разбор ошибок на русском от DeepSeek)
8. `SpeakingExercise` (голосовой ввод + запись для самопроверки + разбор лексики и грамматики)
9. `DialogueExercise` (мини-диалог по сценарию урока)

Каждая ошибка получает понятное **объяснение на русском языке**, фиксируется в `ErrorLog`, а целевые слова автоматически попадают в словарь FSRS.

### 3.6 Speaking & Listening Studio (`/speaking`, `/listening`)
- **Dialogue Simulator:** ролевые диалоги с ИИ (работа, путешествия, фильмы, быт, small talk), голосовой ввод + озвучивание реплик ИИ + разбор ошибок после каждой реплики и итоговый отчёт на русском.
- **Shadowing Mode:** фразы реальной разговорной речи (с сокращениями, связной речью), прослушивание на 0.8x / 1.0x, запись своего голоса и A/B сравнение с эталоном.
- **Listening Comprehension:** тренировка понимания естественной речи по уровню с вопросами и разбором незнакомых выражений.

### 3.7 Vocabulary & Memory (`src/lib/fsrs.ts`, `/vocabulary`)
- Интеграция `ts-fsrs`: расписание карточек (`Again`, `Hard`, `Good`, `Easy`), хранение состояния FSRS и `VocabReviewLog`.
- Автоматическое пополнение из уроков, диалогов и ошибок.
- Отдельные вкладки: «На повторение сегодня», «Все слова», «Устойчивые выражения», «История ошибок», «Память преподавателя».

---

## 4. Навигация и UX

Минималистичный интерфейс (вдохновлённый чистой типографикой Linear / Notion / современных образовательных продуктов, без мультяшной перегрузки):
- `/dashboard` — сегодняшние задания: следующий урок по программе, карточки FSRS к повторению, 5-минутный speaking/listening drill, слабые зоны.
- `/path` — структурированная карта уровней A0–C1 с прогрессом и статусами уроков.
- `/lessons/[code]` — интерактивное прохождение урока с теорией, упражнениями и итоговым разбором.
- `/placement` — адаптивная диагностика 6 навыков.
- `/speaking` — разговорный тренажёр с ИИ и shadowing.
- `/listening` — тренажёр аудирования и понимания живой речи.
- `/vocabulary` — FSRS-повторение, словарь, коллокации, ошибки, память преподавателя.
- `/progress` — радар/профиль по 6 навыкам, история занятий, статистика повторений.
- `/settings` — профиль, переключение языка (English / Español), пригласительные коды, настройки аудио и дневной цели.

---

## 5. Развёртывание и резервное копирование

- `docker-compose.yml` — PostgreSQL 17 + Next.js standalone app + Caddy (автоматический HTTPS через Let's Encrypt).
- `deploy/backup.sh` — ежедневный `pg_dump` с ротацией бэкапов (14 дней).
- `deploy/Caddyfile` — reverse proxy с HTTPS, заголовками безопасности и сжатием.
