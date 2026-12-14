'use client';

import React, { useState } from 'react';

interface AppGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const SLIDES = [
  {
    icon: '🌙',
    title: 'Вкладка «Сегодня»',
    text: 'Твоя карта дня, прогноз энергии и подсказки на каждый день. Совет: сначала отметь своё настроение, а потом тяни карту — так LUNÉA подстроит расшифровку точно под твоё состояние.',
  },
  {
    icon: '💞',
    title: 'Отношения и совместимость',
    text: 'Загружай скриншоты переписок для разбора скрытых смыслов и проверяй совместимость себя с любым человеком — для любых пар (парень и девушка, девушка и девушка, парень и парень), в любви или дружбе.',
  },
  {
    icon: '✨',
    title: 'Натальная карта: своя и чужая',
    text: 'Натальная карта — это твой личный астрологический портрет по дате, времени и городу рождения: характер, таланты и сценарии в любви. В LUNÉA можно построить как свою карту, так и карту партнёра, подруги или любого другого человека.',
  },
  {
    icon: '🔮',
    title: 'Таро и личная память',
    text: 'Делай расклады Таро на любую ситуацию — LUNÉA запоминает контекст твоих вопросов и прошлых карт, чтобы давать всё более точные ответы.',
  },
  {
    icon: '💬',
    title: 'Чат-подружка 24/7',
    text: 'Обычная переписка в чате бесплатна — пиши в любой момент. А через скрепку 📎 можно прикрепить до 5 фото (косметика, образ, переписка) — отправка с фото стоит 1 разбор.',
  },
  {
    icon: '🎁',
    title: 'Разборы и бонусы за подруг',
    text: 'На старте у тебя 3 бесплатных глубоких разбора. Хочешь ещё? Нажми «Поделиться» под любым раскладом, в тарифах или в профиле и отправь ссылку подруге: как только она впервые зайдёт в LUNÉA, вам обеим начислят +2 разбора, а бот сразу пришлёт уведомление.',
  },
];

export default function AppGuideModal({ open, onClose }: AppGuideModalProps) {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  const handleClose = () => {
    setStep(0);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070916]/85 backdrop-blur-md flex items-center justify-center px-5">
      <div className="w-full max-w-sm lunea-card rounded-3xl p-6 border border-[#E6C27A]/30 space-y-5 text-center">
        <div className="flex items-center justify-between text-[11px] text-[#9DA3C2]">
          <span>
            Гид по LUNÉA · {step + 1}/{SLIDES.length}
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="text-[#9DA3C2] hover:text-[#F7F5F0]"
          >
            Пропустить
          </button>
        </div>

        <div className="py-2 space-y-3">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#E6C27A]/15 border border-[#E6C27A]/30 flex items-center justify-center text-3xl">
            {slide.icon}
          </div>
          <h2 className="text-lg font-semibold text-[#F7F5F0]">{slide.title}</h2>
          <p className="text-xs text-[#D6DAE8] leading-relaxed">{slide.text}</p>
        </div>

        <div className="flex items-center justify-center gap-1.5">
          {SLIDES.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === step ? 'w-6 bg-[#E6C27A]' : 'w-1.5 bg-white/20'
              }`}
            />
          ))}
        </div>

        <div className="flex gap-2">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="px-4 py-3 rounded-2xl bg-white/5 border border-white/10 text-xs text-[#D6DAE8]"
            >
              Назад
            </button>
          )}
          <button
            type="button"
            onClick={() => (isLast ? handleClose() : setStep((s) => s + 1))}
            className="flex-1 py-3 rounded-2xl bg-[#E6C27A] text-[#0B0D1E] text-xs font-semibold"
          >
            {isLast ? 'Понятно, поехали ✨' : 'Далее'}
          </button>
        </div>
      </div>
    </div>
  );
}