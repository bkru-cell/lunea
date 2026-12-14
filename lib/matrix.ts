export const ARCANA_NAMES: Record<number, string> = {
  1: 'Маг',
  2: 'Верховная Жрица',
  3: 'Императрица',
  4: 'Император',
  5: 'Иерофант',
  6: 'Влюблённые',
  7: 'Колесница',
  8: 'Справедливость',
  9: 'Отшельник',
  10: 'Колесо Фортуны',
  11: 'Сила',
  12: 'Повешенный',
  13: 'Трансформация',
  14: 'Умеренность',
  15: 'Искушение',
  16: 'Башня',
  17: 'Звезда',
  18: 'Луна',
  19: 'Солнце',
  20: 'Суд',
  21: 'Мир',
  22: 'Шут',
};

export function reduce22(n: number): number {
  let v = Math.abs(Math.trunc(n));
  while (v > 22) {
    v = String(v)
      .split('')
      .reduce((acc, ch) => acc + Number(ch), 0);
  }
  return v === 0 ? 22 : v;
}

export interface MatrixChakraRow {
  number: number;
  name: string;
  color: string;
  physics: number;
  energy: number;
  emotions: number;
}

export interface CalculatedMatrix {
  birthDate: string;
  age: number;
  // Основные точки (Личный квадрат)
  a: number; // Главный талант (день, слева)
  b: number; // Второй талант (месяц, сверху)
  c: number; // Третий талант / вход в финансы (год, справа)
  d: number; // Низ кармического хвоста
  e: number; // Центр (Зона комфорта)
  // Родовой квадрат (углы)
  f: number; // Верх-лево (мужской род)
  g: number; // Верх-право (женский род)
  h: number; // Низ-право (мужской род)
  i: number; // Низ-лево (женский род)
  // Внутренние точки осей
  a1: number;
  a2: number;
  b1: number;
  b2: number;
  c1: number;
  c2: number;
  d1: number;
  d2: number;
  // Линия любви и денег
  love: number;    // Сердечко (канал отношений)
  balance: number; // Точка баланса любви и денег
  money: number;   // Знак $ (денежный канал)
  // Кармический хвост (3 энергии)
  karmicTail: [number, number, number];
  // Предназначения
  purposes: {
    sky: number;
    earth: number;
    personal: number;
    maleLine: number;
    femaleLine: number;
    social: number;
    spiritual: number;
    planetary: number;
  };
  // Карта здоровья (7 чакр + итог)
  chakras: MatrixChakraRow[];
  chakraTotal: { physics: number; energy: number; emotions: number };
  // Энергии ближайших лет (текущий возраст и +2 года)
  yearlyEnergies: Array<{ age: number; energy: number }>;
}

export function calculateDestinyMatrix(birthDate: string): CalculatedMatrix {
  const [yStr, mStr, dStr] = (birthDate || '2000-01-01').split('-');
  const year = Number(yStr) || 2000;
  const month = Number(mStr) || 1;
  const day = Number(dStr) || 1;

  const now = new Date();
  let age = now.getFullYear() - year;
  if (
    now.getMonth() + 1 < month ||
    (now.getMonth() + 1 === month && now.getDate() < day)
  ) {
    age -= 1;
  }
  age = Math.max(0, age);

  const yearSum = String(year)
    .split('')
    .reduce((acc, ch) => acc + Number(ch), 0);

  const a = reduce22(day);
  const b = reduce22(month);
  const c = reduce22(yearSum);
  const d = reduce22(a + b + c);
  const e = reduce22(a + b + c + d);

  const f = reduce22(a + b);
  const g = reduce22(b + c);
  const h = reduce22(c + d);
  const i = reduce22(d + a);

  const a2 = reduce22(a + e);
  const a1 = reduce22(a + a2);
  const b2 = reduce22(b + e);
  const b1 = reduce22(b + b2);
  const c2 = reduce22(c + e);
  const c1 = reduce22(c + c2);
  const d2 = reduce22(d + e);
  const d1 = reduce22(d + d2);

  const balance = reduce22(d2 + c2);
  const love = reduce22(d2 + balance);
  const money = reduce22(c2 + balance);

  const sky = reduce22(b + d);
  const earth = reduce22(a + c);
  const personal = reduce22(sky + earth);

  const maleLine = reduce22(f + h);
  const femaleLine = reduce22(g + i);
  const social = reduce22(maleLine + femaleLine);

  const spiritual = reduce22(personal + social);
  const planetary = reduce22(social + spiritual);

  const anahataP = reduce22(a2 + e);
  const anahataE = reduce22(b2 + e);

  const chakras: MatrixChakraRow[] = [
    { number: 7, name: 'Сахасрара', color: '#8B5CF6', physics: a, energy: b, emotions: reduce22(a + b) },
    { number: 6, name: 'Аджна', color: '#3B82F6', physics: a1, energy: b1, emotions: reduce22(a1 + b1) },
    { number: 5, name: 'Вишудха', color: '#06B6D4', physics: a2, energy: b2, emotions: reduce22(a2 + b2) },
    { number: 4, name: 'Анахата', color: '#22C55E', physics: anahataP, energy: anahataE, emotions: reduce22(anahataP + anahataE) },
    { number: 3, name: 'Манипура', color: '#EAB308', physics: e, energy: e, emotions: reduce22(e + e) },
    { number: 2, name: 'Свадхистана', color: '#F97316', physics: c2, energy: d2, emotions: reduce22(c2 + d2) },
    { number: 1, name: 'Муладхара', color: '#EF4444', physics: c, energy: d, emotions: reduce22(c + d) },
  ];

  const chakraTotal = {
    physics: reduce22(chakras.reduce((s, r) => s + r.physics, 0)),
    energy: reduce22(chakras.reduce((s, r) => s + r.energy, 0)),
    emotions: reduce22(chakras.reduce((s, r) => s + r.emotions, 0)),
  };

  // Прогноз по годам (8 секторов по 10 лет: a->f->b->g->c->h->d->i->a)
  const corners = [a, f, b, g, c, h, d, i, a];
  const getAgeEnergy = (targetAge: number): number => {
    const wrapped = ((targetAge % 80) + 80) % 80;
    const seg = Math.floor(wrapped / 10);
    const offset = wrapped % 10;
    const start = corners[seg];
    const end = corners[seg + 1];
    const mid5 = reduce22(start + end);
    if (offset === 0) return start;
    if (offset === 5) return mid5;
    if (offset < 5) {
      const mid25 = reduce22(start + mid5);
      if (offset <= 2) return reduce22(start + mid25);
      return reduce22(mid25 + mid5);
    }
    const mid75 = reduce22(mid5 + end);
    if (offset <= 7) return reduce22(mid5 + mid75);
    return reduce22(mid75 + end);
  };

  const yearlyEnergies = [age, age + 1, age + 2].map((aVal) => ({
    age: aVal,
    energy: getAgeEnergy(aVal),
  }));

  return {
    birthDate,
    age,
    a, b, c, d, e,
    f, g, h, i,
    a1, a2, b1, b2, c1, c2, d1, d2,
    love,
    balance,
    money,
    karmicTail: [d2, d1, d],
    purposes: {
      sky,
      earth,
      personal,
      maleLine,
      femaleLine,
      social,
      spiritual,
      planetary,
    },
    chakras,
    chakraTotal,
    yearlyEnergies,
  };
}

export function buildMatrixSummaryText(m: CalculatedMatrix): string {
  return [
    `Дата: ${m.birthDate} (возраст ${m.age})`,
    `Таланты: главный ${m.a} (${ARCANA_NAMES[m.a]}), к 20 годам ${m.b} (${ARCANA_NAMES[m.b]}), к 40 годам ${m.c} (${ARCANA_NAMES[m.c]})`,
    `Зона комфорта (центр): ${m.e} (${ARCANA_NAMES[m.e]})`,
    `Кармический хвост: ${m.karmicTail.join('-')}`,
    `Отношения: ${m.love}, Баланс: ${m.balance}, Деньги: ${m.money}`,
    `Родовые линии: М(${m.f}/${m.h} -> ${m.purposes.maleLine}), Ж(${m.g}/${m.i} -> ${m.purposes.femaleLine})`,
    `Предназначение: личное ${m.purposes.personal}, социальное ${m.purposes.social}, духовное ${m.purposes.spiritual}, планетарное ${m.purposes.planetary}`,
    `Энергии лет: ${m.yearlyEnergies.map((y) => `${y.age} лет — ${y.energy}`).join(', ')}`,
  ].join('; ');
}
export function calculateCompatibilityMatrix(
  birthDate1: string,
  birthDate2: string
): CalculatedMatrix {
  const m1 = calculateDestinyMatrix(birthDate1);
  const m2 = calculateDestinyMatrix(birthDate2);
  const sum = (x: number, y: number) => reduce22(x + y);

  const a = sum(m1.a, m2.a);
  const b = sum(m1.b, m2.b);
  const c = sum(m1.c, m2.c);
  const d = sum(m1.d, m2.d);
  const e = sum(m1.e, m2.e);

  const f = sum(m1.f, m2.f);
  const g = sum(m1.g, m2.g);
  const h = sum(m1.h, m2.h);
  const i = sum(m1.i, m2.i);

  const a1 = sum(m1.a1, m2.a1);
  const a2 = sum(m1.a2, m2.a2);
  const b1 = sum(m1.b1, m2.b1);
  const b2 = sum(m1.b2, m2.b2);
  const c1 = sum(m1.c1, m2.c1);
  const c2 = sum(m1.c2, m2.c2);
  const d1 = sum(m1.d1, m2.d1);
  const d2 = sum(m1.d2, m2.d2);

  const love = sum(m1.love, m2.love);
  const balance = sum(m1.balance, m2.balance);
  const money = sum(m1.money, m2.money);

  const sky = sum(m1.purposes.sky, m2.purposes.sky);
  const earth = sum(m1.purposes.earth, m2.purposes.earth);
  const personal = sum(m1.purposes.personal, m2.purposes.personal);
  const maleLine = sum(m1.purposes.maleLine, m2.purposes.maleLine);
  const femaleLine = sum(m1.purposes.femaleLine, m2.purposes.femaleLine);
  const social = sum(m1.purposes.social, m2.purposes.social);
  const spiritual = sum(m1.purposes.spiritual, m2.purposes.spiritual);
  const planetary = sum(m1.purposes.planetary, m2.purposes.planetary);

  return {
    birthDate: `${birthDate1} + ${birthDate2}`,
    age: 0,
    a, b, c, d, e,
    f, g, h, i,
    a1, a2, b1, b2, c1, c2, d1, d2,
    love,
    balance,
    money,
    karmicTail: [d2, d1, d],
    purposes: {
      sky,
      earth,
      personal,
      maleLine,
      femaleLine,
      social,
      spiritual,
      planetary,
    },
    chakras: [],
    chakraTotal: { physics: 0, energy: 0, emotions: 0 },
    yearlyEnergies: [],
  };
}

export function buildCompatibilityMatrixSummaryText(
  m: CalculatedMatrix,
  name1: string,
  name2: string
): string {
  return [
    `Пара: ${name1} и ${name2} (${m.birthDate})`,
    `Для чего встретились (визитка): ${m.a} (${ARCANA_NAMES[m.a]})`,
    `Духовная связь (верх): ${m.b} (${ARCANA_NAMES[m.b]})`,
    `Зона комфорта пары (центр): ${m.e} (${ARCANA_NAMES[m.e]})`,
    `Материальная карма / финансы (право): ${m.c} (${ARCANA_NAMES[m.c]})`,
    `Кармический хвост пары (низ): ${m.karmicTail.join('-')}`,
    `Отношения: ${m.love}, Баланс: ${m.balance}, Деньги пары: ${m.money}`,
    `Родовые задачи пары: М(${m.f}/${m.h} -> ${m.purposes.maleLine}), Ж(${m.g}/${m.i} -> ${m.purposes.femaleLine})`,
    `Предназначение пары: личное ${m.purposes.personal} (Небо ${m.purposes.sky}/Земля ${m.purposes.earth}), социальное ${m.purposes.social}, духовное ${m.purposes.spiritual}`,
  ].join('; ');
}
