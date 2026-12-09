export type PlanCode = 'free' | 'sos' | 'week' | 'month' | 'year';

export interface TariffItem {
  code: 'sos' | 'week' | 'month' | 'year' | 'pdf_solar' | 'pdf_venus';
  title: string;
  subtitle: string;
  priceRub: number;
  priceStars: number;
  badge?: string;
  durationDays?: number;
  deepReadingsToAdd?: number;
}

export const TARIFFS: TariffItem[] = [
  {
    code: 'sos',
    title: 'SOS-разбор',
    subtitle: '1 глубокий разбор скриншота, расклад или совместимость',
    priceRub: 149,
    priceStars: 75,
    deepReadingsToAdd: 1,
  },
  {
    code: 'week',
    title: 'Острый период · 7 дней',
    subtitle: 'Полный доступ ко всем модулям на неделю',
    priceRub: 349,
    priceStars: 175,
    badge: 'Популярно',
    durationDays: 7,
  },
  {
    code: 'month',
    title: 'Полный доступ · 1 месяц',
    subtitle: 'Безлимитные разборы, Таро, синастрия и подруга с памятью',
    priceRub: 790,
    priceStars: 400,
    durationDays: 30,
  },
  {
    code: 'year',
    title: 'Год с LUNÉA · 12 месяцев',
    subtitle: 'Выгода ~47% (~415 ₽/мес) + приоритет новых функций',
    priceRub: 4990,
    priceStars: 2500,
    badge: 'Выгода 47%',
    durationDays: 365,
  },
  {
    code: 'pdf_venus',
    title: 'PDF-разбор «Код твоей Венеры»',
    subtitle: 'Именной отчёт на 12–15 страниц про любовь и отношения',
    priceRub: 590,
    priceStars: 300,
  },
  {
    code: 'pdf_solar',
    title: 'PDF-разбор «Личный год (Соляр)»',
    subtitle: 'Персональный прогноз на 12 месяцев по дате рождения',
    priceRub: 590,
    priceStars: 300,
  },
];

export const FREE_LIMITS = {
  INITIAL_DEEP_READINGS: 1,
  COMPANION_FREE_MESSAGES: 5,
  WEEK_PLAN_DAILY_CAP: 50,
  REFERRAL_BONUS_DAYS: 3,
};

export const THEME_COLORS = {
  bgPrimary: '#0B0D1E',     // Глубокий ночной индиго
  bgCard: '#141833',        // Тёмная карточка с полупрозрачностью
  goldPrimary: '#E6C27A',   // Тёплое золото
  goldSoft: '#F5DFB0',      // Светлый лунный блик
  roseAccent: '#D98A9C',    // Нежный пыльно-розовый акцент
  textPrimary: '#F7F5F0',   // Лунный крем
  textMuted: '#9DA3C2',     // Приглушённый лавандово-серый
};