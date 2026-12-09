import { UserProfile } from '@/types/lunea';

export interface TarotCardItem {
  id: string;
  name: string;
  arcana: string;
  uprightMeaning: string;
  loveHint: string;
  dailyAdvice: string;
}

export const TAROT_DECK: TarotCardItem[] = [
  {
    id: 'magician',
    name: 'Маг',
    arcana: 'Старший аркан I',
    uprightMeaning:
      'У тебя уже есть нужные слова, ясность и внутренний ресурс, чтобы задать тон ситуации.',
    loveHint: 'Не жди пассивно — сделай один спокойный и честный шаг первой.',
    dailyAdvice: 'Говори ясно и бережно: сегодня твоё слово имеет особый вес.',
  },
  {
    id: 'high-priestess',
    name: 'Верховная Жрица',
    arcana: 'Старший аркан II',
    uprightMeaning:
      'Ответ сейчас не снаружи, а в тишине и твоей первой, самой честной интуиции.',
    loveHint: 'Наблюдай за действиями и паузами, не додумывая лишнюю тревогу.',
    dailyAdvice:
      'Не торопись с выводами до вечера — дай фактам проявиться самим.',
  },
  {
    id: 'empress',
    name: 'Императрица',
    arcana: 'Старший аркан III',
    uprightMeaning:
      'Время тепла, заботы о себе, красоты и мягкого раскрытия без давления.',
    loveHint:
      'Твоя женская энергия и спокойная уверенность притягивают сильнее тревоги.',
    dailyAdvice:
      'Побалуй себя сегодня чем-то телесным и красивым — без чувства вины.',
  },
  {
    id: 'lovers',
    name: 'Влюблённые',
    arcana: 'Старший аркан VI',
    uprightMeaning:
      'Важный выбор сердца, честность перед собой и проверка на настоящую близость.',
    loveHint:
      'Смотри, совпадают ли слова и поступки — там кроется главный ответ.',
    dailyAdvice:
      'Выбирай то, после чего внутри становится тише, а не тревожнее.',
  },
  {
    id: 'strength',
    name: 'Сила',
    arcana: 'Старший аркан VIII',
    uprightMeaning:
      'Мягкая внутренняя опора сильнее жёсткого контроля и резких реакций.',
    loveHint:
      'Спокойные границы звучат увереннее любых упрёков и попыток доказать.',
    dailyAdvice:
      'Сохраняй мягкость к себе — тебе не нужно воевать, чтобы быть услышанной.',
  },
  {
    id: 'star',
    name: 'Звезда',
    arcana: 'Старший аркан XVII',
    uprightMeaning:
      'Свет после тумана, надежда, восстановление и тихое чувство «всё наладится».',
    loveHint:
      'Отпусти напряжение последних дней — пространство вокруг начинает смягчаться.',
    dailyAdvice: 'Верь в свой ритм и оставь место для лёгкости и вдохновения.',
  },
  {
    id: 'moon',
    name: 'Луна',
    arcana: 'Старший аркан XVIII',
    uprightMeaning:
      'Эмоции и подсознание сейчас обострены — тени кажутся больше, чем есть на самом деле.',
    loveHint:
      'Не принимай ночные домыслы за истину и не спрашивай в состоянии паники.',
    dailyAdvice:
      'Сделай паузу, выдохни и перепроверь свои тревоги завтра при ясном свете.',
  },
  {
    id: 'sun',
    name: 'Солнце',
    arcana: 'Старший аркан XIX',
    uprightMeaning:
      'Ясность, тепло, искренность и ощущение, что ты снова на своей стороне.',
    loveHint:
      'Открытость и лёгкость сейчас считываются легко и без лишних игр.',
    dailyAdvice: 'Позволь себе радоваться простым моментам дня прямо сейчас.',
  },
];

export function getDailyAstroBackground(
  dateStr = new Date().toISOString().slice(0, 10)
) {
  const moonSigns = [
    {
      sign: 'Луна в Рыбах ♓',
      tone: 'Тонкая эмпатия и сны',
      note: 'День для бережности к чувствам, музыки и тишины — не дави на себя и других.',
    },
    {
      sign: 'Луна в Тельце ♉',
      tone: 'Заземление и тепло',
      note: 'Хорошее время для уюта, спокойных разговоров и опоры на реальные действия.',
    },
    {
      sign: 'Луна в Весах ♎',
      tone: 'Баланс и диалог',
      note: 'Фокус на гармонии, уважительных границах и честном обмене мнениями.',
    },
    {
      sign: 'Луна в Скорпионе ♏',
      tone: 'Глубина и честность',
      note: 'Подтексты чувствуются острее обычного — выбирай глубину вместо подозрительности.',
    },
    {
      sign: 'Луна в Раке ♋',
      tone: 'Забота и дом',
      note: 'Хочется безопасности и своих людей — береги свой внутренний ресурс.',
    },
  ];

  const dayNum = dateStr
    .split('-')
    .reduce((acc, part) => acc + Number(part || 0), 0);
  return moonSigns[dayNum % moonSigns.length];
}

export function getCardOfTheDay(
  dateStr = new Date().toISOString().slice(0, 10)
): TarotCardItem {
  const dayNum = dateStr
    .split('-')
    .reduce((acc, part) => acc + Number(part || 0), 0);
  return TAROT_DECK[dayNum % TAROT_DECK.length];
}

export function hasActiveSubscription(user: UserProfile): boolean {
  if (!['week', 'month', 'year'].includes(user.plan_code)) return false;
  if (!user.subscription_expires_at) return true;
  return new Date(user.subscription_expires_at).getTime() > Date.now();
}

export function canRunDeepAnalysis(user: UserProfile): {
  allowed: boolean;
  source: 'subscription' | 'paid_credits' | 'free_gift' | 'none';
} {
  if (hasActiveSubscription(user)) {
    return { allowed: true, source: 'subscription' };
  }
  if (user.paid_deep_readings_left > 0) {
    return { allowed: true, source: 'paid_credits' };
  }
  if (user.free_deep_readings_left > 0) {
    return { allowed: true, source: 'free_gift' };
  }
  return { allowed: false, source: 'none' };
}
