import Link from "next/link";
import { redirect } from "next/navigation";
import { IconArrowRight } from "@/components/icons/ParlaIcons";
import { getCurrentUser } from "@/lib/auth";
import { RetroWindow } from "@/components/RetroWindow";

export default async function LandingPage() {
  const user = await getCurrentUser();
  if (user) {
    if (!user.activeProfile?.placementCompleted) {
      redirect("/placement");
    }
    redirect("/dashboard");
  }

  return (
    <div className="entry-screen min-h-screen bg-[#F1EFE9] text-[#171717]">
      {/* Top Swiss Editorial Masthead */}
      <header className="border-b border-[#171717] bg-[#F1EFE9] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-baseline gap-3">
            <span className="font-editorial italic text-3xl leading-none tracking-tight">
              Parla
            </span>
            <span className="hidden sm:inline font-mono-tech text-[11px] uppercase tracking-widest text-[#52504B]">
              // EN · ES · CEFR A0–C1
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/login"
              className="px-4 py-2 border border-[#171717] font-mono-tech text-xs uppercase tracking-wider hover:bg-[#171717] hover:text-[#F1EFE9] transition-colors"
            >
              Войти
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 border border-[#171717] bg-[#1937E8] text-[#F1EFE9] font-mono-tech text-xs uppercase tracking-wider hover:bg-[#E5EB3C] hover:text-[#171717] transition-colors"
            >
              По приглашению →
            </Link>
          </div>
        </div>
      </header>

      {/* Expressive Hero Poster */}
      <section className="border-b border-[#171717] bg-[#1937E8] text-[#F1EFE9] relative overflow-hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left Typography Column */}
          <div className="lg:col-span-7 px-5 sm:px-10 py-14 sm:py-20 flex flex-col justify-between gap-10 border-b lg:border-b-0 lg:border-r border-[#F1EFE9]/25">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 bg-[#E5EB3C] text-[#171717] px-3 py-1 font-mono-tech text-[11px] uppercase tracking-widest font-semibold">
                <span>PARLA_OS 2.0</span>
                <span>•</span>
                <span>SELF-HOSTED EDITION</span>
              </div>

              <h1 className="font-editorial text-5xl sm:text-7xl lg:text-[84px] leading-[0.94] tracking-tight">
                Speak like you{" "}
                <span className="italic text-[#E5EB3C]">already think.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#F1EFE9]/90 max-w-xl leading-relaxed">
                Персональная образовательная система для изучения английского и
                испанского. Не чат-бот и не игра в серии — а строгая программа
                CEFR A0–C1, честная диагностика 6 навыков, разговорная практика и
                память FSRS.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-[#E5EB3C] text-[#171717] border border-[#171717] font-mono-tech text-xs font-semibold uppercase tracking-wider hard-offset hover:bg-[#F1EFE9] transition-colors"
              >
                Начать с диагностики
                <IconArrowRight size={15} />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-6 py-3.5 border border-[#F1EFE9]/70 text-[#F1EFE9] font-mono-tech text-xs uppercase tracking-wider hover:bg-[#F1EFE9] hover:text-[#171717] transition-colors"
              >
                У меня есть аккаунт
              </Link>
            </div>
          </div>

          {/* Right Editorial Sculpture Print */}
          <div className="lg:col-span-5 bg-halftone-cobalt p-6 sm:p-10 flex items-center justify-center">
            <RetroWindow
              title="PARLA_ARCHIVE // FIG_01.RISO"
              tag="EN + ES"
              accent="acid"
              className="w-full max-w-sm"
            >
              <div className="relative bg-[#F1EFE9] overflow-hidden">
                <img
                  src="/art/hero-bust-cobalt.webp"
                  alt="Classical marble bust in cobalt and acid yellow halftone print"
                  className="w-full h-auto block object-cover"
                />
                <div className="border-t border-[#171717] bg-[#F1EFE9] px-3 py-2 flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-widest text-[#171717]">
                  <span>SPEAKING · LISTENING</span>
                  <span className="text-[#1937E8] font-semibold">ACTIVE RECALL</span>
                </div>
              </div>
            </RetroWindow>
          </div>
        </div>
      </section>

      {/* Swiss 4-Column Spec Strip */}
      <section className="border-b border-[#171717] bg-[#F1EFE9]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#171717]">
          {[
            {
              num: "01",
              title: "Честная диагностика",
              desc: "Адаптивный тест отдельно оценивает Grammar, Vocabulary, Reading, Listening, Writing и Speaking. Разговорная речь никогда не оценивается по тексту.",
            },
            {
              num: "02",
              title: "Программа A0–C1",
              desc: "Последовательная структура уровней, юнитов и уроков с учебными целями, пререквизитами и порогом прохождения.",
            },
            {
              num: "03",
              title: "Живая речь и Shadowing",
              desc: "Ролевые диалоги с ИИ, голосовой ввод, запись собственного голоса для A/B сравнения и тренировка понимания носителей.",
            },
            {
              num: "04",
              title: "Память FSRS",
              desc: "Алгоритм ts-fsrs автоматически подбирает интервалы повторения слов, устойчивых выражений и ваших личных ошибок.",
            },
          ].map((item) => (
            <div key={item.num} className="p-6 sm:p-8 space-y-3">
              <div className="font-mono-tech text-xs text-[#1937E8] font-semibold">
                [{item.num}]
              </div>
              <h2 className="font-editorial text-2xl text-[#171717]">
                {item.title}
              </h2>
              <p className="text-sm text-[#52504B] leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Asymmetric Dual-Language Specimen Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5">
            <div className="border border-[#171717] bg-white hard-offset overflow-hidden">
              <img
                src="/art/sculpture-dialogue-pink.webp"
                alt="Roman marble sculpture profile with dusty pink and burgundy risograph overlay"
                className="w-full h-auto block"
              />
              <div className="border-t border-[#171717] bg-[#E7A8C6] px-4 py-2.5 flex items-center justify-between font-mono-tech text-[11px] uppercase tracking-wider text-[#171717]">
                <span>DUAL TRACK SYSTEM</span>
                <span>PRIVATE · 2+ USERS</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="font-mono-tech text-xs uppercase tracking-widest text-[#80254A]">
              // ДВЕ НЕЗАВИСИМЫЕ ТРАЕКТОРИИ
            </div>
            <h2 className="font-editorial text-4xl sm:text-5xl leading-[1.02]">
              Переводит пассивное понимание в{" "}
              <span className="italic underline decoration-[#1937E8] decoration-2 underline-offset-4">
                уверенную речь
              </span>
              .
            </h2>
            <p className="text-base text-[#52504B] leading-relaxed max-w-2xl">
              Каждый участник получает собственный профиль, историю ошибок,
              память преподавателя и словарь FSRS. Можно свободно переключаться
              между English и Español — прогресс и уровни навыков хранятся
              полностью раздельно.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="border border-[#171717] bg-white p-5 space-y-2">
                <div className="flex items-center justify-between font-mono-tech text-xs">
                  <span className="bg-[#1937E8] text-[#F1EFE9] px-2 py-0.5 font-semibold">
                    EN
                  </span>
                  <span className="text-[#52504B]">16 УРОКОВ · A0–C1</span>
                </div>
                <div className="font-editorial text-2xl">English Track</div>
                <p className="text-xs text-[#52504B] leading-relaxed">
                  От базовых схем до связной речи носителей, фразовых глаголов,
                  подкастов и идиоматических дискуссий.
                </p>
              </div>
              <div className="border border-[#171717] bg-white p-5 space-y-2">
                <div className="flex items-center justify-between font-mono-tech text-xs">
                  <span className="bg-[#80254A] text-[#F1EFE9] px-2 py-0.5 font-semibold">
                    ES
                  </span>
                  <span className="text-[#52504B]">10 УРОКОВ · A0–C1</span>
                </div>
                <div className="font-editorial text-2xl">Español Track</div>
                <p className="text-xs text-[#52504B] leading-relaxed">
                  Ser/Estar, живой разговорный темп, Indefinido vs Imperfecto,
                  Subjuntivo и естественные связки.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#171717] bg-[#171717] text-[#F1EFE9] py-8 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 font-mono-tech text-xs">
          <div className="flex items-baseline gap-3">
            <span className="font-editorial italic text-2xl text-[#E5EB3C]">
              Parla
            </span>
            <span className="opacity-60">PERSONAL LANGUAGE LEARNING SYSTEM</span>
          </div>
          <div className="flex items-center gap-4 opacity-80">
            <Link href="/login" className="hover:text-[#E5EB3C]">
              ВХОД
            </Link>
            <Link href="/register" className="hover:text-[#E5EB3C]">
              РЕГИСТРАЦИЯ
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
