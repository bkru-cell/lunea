import { NextRequest, NextResponse } from 'next/server';
import { consumeReadingOrCheckLimit } from '@/lib/limits';
import { fetchGeminiWithFallback } from '@/lib/gemini';
import { getSupabaseAdminClient } from '@/lib/supabase';
import {
  ARCANA_NAMES,
  buildCompatibilityMatrixSummaryText,
  buildMatrixSummaryText,
  calculateCompatibilityMatrix,
  calculateDestinyMatrix,
  CalculatedMatrix,
} from '@/lib/matrix';

export const maxDuration = 60;

export interface MatrixSubItem {
  id: string;
  title: string;
  numbers: string;
  content: string;
}

export interface MatrixChapter {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  items: MatrixSubItem[];
}

export interface DestinyMatrixResult {
  person_name: string;
  birth_date: string;
  is_pair?: boolean;
  short_summary: string;
  matrix: CalculatedMatrix;
  chapters: MatrixChapter[];
  created_at: string;
}

function hasValidChapters(chapters: unknown): boolean {
  if (!Array.isArray(chapters) || chapters.length === 0) return false;
  return chapters.every(
    (ch: any) =>
      Array.isArray(ch?.items) &&
      ch.items.length > 0 &&
      ch.items.every(
        (it: any) => typeof it?.content === 'string' && it.content.trim().length > 20
      )
  );
}

function arcanaLabel(num: number): string {
  const name = ARCANA_NAMES[num];
  return name ? `${num} (${name})` : String(num);
}

function buildDefaultPairChapters(
  m: CalculatedMatrix,
  cleanName: string,
  cleanPartnerName: string
): MatrixChapter[] {
  return [
    {
      id: 'meeting',
      emoji: '✨',
      title: 'Смысл встречи и задачи пары',
      subtitle: 'Для чего встретились, цели внутри союза и в социуме',
      items: [
        {
          id: 'why_met',
          title: 'Для чего вы встретились',
          numbers: `${m.a} · ${m.b}`,
          content: `Энергии ${arcanaLabel(m.a)} и ${arcanaLabel(m.b)} показывают, что встреча ${cleanName} и ${cleanPartnerName} не случайна: она запускает внутренний рост и помогает выйти за рамки привычных сценариев.\n\nВ плюсе вы быстро вдохновляете друг друга и чувствуете живой интерес, а в минусе можете проверять границы. Главный совет — сохранять честность и не пытаться переделать партнёра под свой шаблон.`,
        },
        {
          id: 'pair_tasks',
          title: 'Задачи и цели внутри пары',
          numbers: `${m.e} · ${m.purposes.personal}`,
          content: `Центр матрицы пары ${arcanaLabel(m.e)} и личное предназначение союза ${arcanaLabel(m.purposes.personal)} отвечают за атмосферу внутри отношений. Когда вы на одной волне, рядом появляется ощущение опоры и тепла.\n\nЧтобы энергии работали в плюс, важно регулярно сверять ожидания и проговаривать, что каждому нужно для спокойствия и доверия.`,
        },
        {
          id: 'social_purpose',
          title: 'Задача и предназначение пары для социума',
          numbers: `${m.purposes.social} · ${m.purposes.spiritual}`,
          content: `Социальная задача пары идёт через энергию ${arcanaLabel(m.purposes.social)}, а духовный вектор — через ${arcanaLabel(m.purposes.spiritual)}. Вместе вы способны создать заметный результат, общий проект или сильное окружение.\n\nНе замыкайтесь только на бытовых вопросах: общие планы, поездки и совместные цели заметно укрепляют ваш союз.`,
        },
      ],
    },
    {
      id: 'resources',
      emoji: '🔋',
      title: 'Ресурсы и наполнение',
      subtitle: 'Точка силы пары, духовная близость и быт',
      items: [
        {
          id: 'pair_resources',
          title: 'Ресурсы пары и от чего наполняется союз',
          numbers: `${m.e} · ${m.a} · ${m.c}`,
          content: `Точка наполнения вашего союза держится на связке ${arcanaLabel(m.e)}, ${arcanaLabel(m.a)} и ${arcanaLabel(m.c)}. Пара быстро восстанавливается через живые эмоции, смену обстановки и время вдвоём без лишней суеты.\n\nВ минусе ресурс уходит в усталость и недосказанность. Добавляйте в расписание маленькие общие ритуалы, которые радуют обоих.`,
        },
        {
          id: 'spiritual_life',
          title: 'Духовная близость, цели, планы и быт пары',
          numbers: `${m.b} · ${m.purposes.sky} · ${m.purposes.earth}`,
          content: `Баланс линии Неба ${arcanaLabel(m.purposes.sky)} и линии Земли ${arcanaLabel(m.purposes.earth)} при поддержке ${arcanaLabel(m.b)} показывает, что вам важно соединять душевные разговоры с понятными земными договорённостями.\n\nКогда быт распределён честно, а общие планы прозрачны, духовная близость раскрывается легко и без напряжения.`,
        },
      ],
    },
    {
      id: 'roles',
      emoji: '💃',
      title: 'Роли мужчины и женщины',
      subtitle: 'Как ведёт себя каждый и что важно проработать',
      items: [
        {
          id: 'man_role',
          title: 'Как ведёт себя мужчина и что ему важно проработать',
          numbers: `${m.f} · ${m.h} · ${m.purposes.maleLine}`,
          content: `Мужская линия пары проходит через энергии ${arcanaLabel(m.f)}, ${arcanaLabel(m.h)} и итог ${arcanaLabel(m.purposes.maleLine)}. В плюсе это надёжность, инициатива и умение брать ответственность за решения.\n\nВ минусе может проявляться упрямство или закрытость в эмоциях. Важно не уходить в контроль, а опираться на спокойный диалог.`,
        },
        {
          id: 'woman_role',
          title: 'Как ведёт себя женщина и что ей важно проработать',
          numbers: `${m.g} · ${m.i} · ${m.purposes.femaleLine}`,
          content: `Женская линия пары раскрывается через ${arcanaLabel(m.g)}, ${arcanaLabel(m.i)} и ${arcanaLabel(m.purposes.femaleLine)}. В плюсе это мягкая сила, интуиция, умение создавать уют и вдохновлять союз.\n\nВ минусе возможны сомнения в себе или желание всё контролировать. Главная точка роста — доверять себе и прямо говорить о своих желаниях.`,
        },
      ],
    },
    {
      id: 'love_money',
      emoji: '💕',
      title: 'Отношения и деньги в паре',
      subtitle: 'Любовный и финансовый каналы союза',
      items: [
        {
          id: 'pair_relations',
          title: 'Отношения в паре',
          numbers: `${m.d2}-${m.love}-${m.balance}`,
          content: `Канал отношений пары ${m.d2}-${m.love}-${m.balance} (ключевая энергия любви — ${arcanaLabel(m.love)}) показывает, что близость строится на искренности, взаимном уважении и умении слышать друг друга.\n\nЕсли не копить мелкие обиды и вовремя проговаривать чувства, романтика и тепло сохраняются надолго.`,
        },
        {
          id: 'pair_money',
          title: 'Деньги в паре',
          numbers: `${m.c2}-${m.balance}-${m.money}`,
          content: `Финансовый канал союза ${m.c2}-${m.balance}-${m.money} (энергия денег — ${arcanaLabel(m.money)}) усиливается, когда у пары есть общая цель и понятные правила обращения с бюджетом.\n\nИзбегайте финансовых недомолвок: взаимная поддержка в карьере и проектах открывает для вас заметный рост дохода.`,
        },
      ],
    },
    {
      id: 'karma',
      emoji: '🌀',
      title: 'Карма и сложности союза',
      subtitle: 'Кармические уроки, риски и точка расставания',
      items: [
        {
          id: 'pair_problems',
          title: 'Задачи, проблемы и сложности в паре',
          numbers: `${m.d} · ${m.c}`,
          content: `Сложности в союзе чаще всего связаны с энергиями ${arcanaLabel(m.d)} и ${arcanaLabel(m.c)}: борьбой за правоту, усталостью или разным темпом принятия решений.\n\nЕсли вовремя замечать момент, когда эмоции начинают зашкаливать, и брать короткую паузу, острые углы сглаживаются без последствий.`,
        },
        {
          id: 'pair_karma',
          title: 'Кармические уроки и негативная карма',
          numbers: m.karmicTail.join('-'),
          content: `Кармический хвост пары ${m.karmicTail.join('-')} подсвечивает повторяющийся сценарий, который важно пройти осознанно: не уходить в крайности, не проверять чувства на прочность и беречь доверие.\n\nКак только вы выбираете честность вместо обид и игр в молчанку, этот урок превращается в сильную опору союза.`,
        },
        {
          id: 'breakup_reason',
          title: 'Возможная причина расставания на уровне души',
          numbers: `${m.d2}-${m.d1}-${m.d}`,
          content: `Зона риска ${m.d2}-${m.d1}-${m.d} предупреждает: пара может отдаляться, если пропадает живой интерес друг к другу, копятся невысказанные претензии или нарушаются личные границы.\n\nПрофилактика простая — не воспринимать партнёра как данность и вовремя возвращать в отношения внимание и тепло.`,
        },
      ],
    },
    {
      id: 'family',
      emoji: '👨‍👩‍👧',
      title: 'Семья и дети',
      subtitle: 'Партнёры как родители и уроки от детей',
      items: [
        {
          id: 'as_parents',
          title: 'Партнёры как родители',
          numbers: `${m.a}-${m.a1}-${m.a2}`,
          content: `Линия родительства ${m.a}-${m.a1}-${m.a2} показывает, что вы способны дать детям живой пример, поддержку и ощущение защищённости, если сами остаётесь командой.\n\nВажно давать ребёнку свободу выбора и не переносить на него собственные страхи или несбывшиеся ожидания.`,
        },
        {
          id: 'kids_lesson',
          title: 'Чему дети придут научить эту пару',
          numbers: `${m.b}-${m.b1}-${m.b2}`,
          content: `Энергии ${m.b}-${m.b1}-${m.b2} говорят о том, что дети учат вашу пару терпению, гибкости и умению радоваться простым моментам жизни.\n\nЧерез заботу о семье вы оба становитесь мудрее, спокойнее и сильнее в своих решениях.`,
        },
      ],
    },
  ];
}

function buildDefaultPersonalChapters(
  m: CalculatedMatrix,
  cleanName: string
): MatrixChapter[] {
  return [
    {
      id: 'personality',
      emoji: '✨',
      title: 'Личность, таланты и ресурс',
      subtitle: 'Характер, зона комфорта, ресурс и программы',
      items: [
        {
          id: 'talents',
          title: 'Личные качества и 3 таланта',
          numbers: `${m.a} · ${m.b} · ${m.c}`,
          content: `Твои ключевые таланты идут через энергии ${arcanaLabel(m.a)}, ${arcanaLabel(m.b)} и ${arcanaLabel(m.c)}. В плюсе они дают ${cleanName} яркую индивидуальность, живую интуицию и способность притягивать нужные возможности.\n\nВ минусе возможны сомнения в себе или распыление сил. Опирайся на свои сильные стороны и не обесценивай собственные результаты.`,
        },
        {
          id: 'comfort',
          title: 'Точка душевного комфорта',
          numbers: `${m.e}`,
          content: `Центр твоей матрицы — энергия ${arcanaLabel(m.e)}. Именно в этом состоянии ты чувствуешь внутреннюю опору, спокойствие и прилив сил.\n\nКогда жизнь становится слишком суетливой, возвращайся к делам и людям, рядом с которыми эта энергия раскрывается естественно.`,
        },
        {
          id: 'resource',
          title: 'Что открывает блага и ресурс',
          numbers: `${m.a} · ${m.e} · ${m.c}`,
          content: `Твой ресурс напрямую связан со связкой ${arcanaLabel(m.a)}, ${arcanaLabel(m.e)} и ${arcanaLabel(m.c)}. Энергия быстро восстанавливается через движение, честность с собой и дела, которые приносят живое удовольствие.\n\nИзбегай длительного выгорания: регулярный отдых для тебя не слабость, а топливо для роста.`,
        },
        {
          id: 'programs',
          title: 'Ключевые программы матрицы',
          numbers: `${m.a}-${m.b}-${m.e}`,
          content: `Связка ${m.a}-${m.b}-${m.e} задаёт главный жизненный ритм: учиться доверять себе, смело проявляться и не зависеть от чужого одобрения.\n\nЧем осознаннее ты выбираешь свой путь, тем легче складываются обстоятельства вокруг.`,
        },
      ],
    },
    {
      id: 'money',
      emoji: '💼',
      title: 'Деньги, карьера и самореализация',
      subtitle: 'Денежный канал, дело для души и рост дохода',
      items: [
        {
          id: 'money_channel',
          title: 'Деньги в Матрице',
          numbers: `${m.c2}-${m.balance}-${m.money}`,
          content: `Твой денежный канал ${m.c2}-${m.balance}-${m.money} (ключевая энергия — ${arcanaLabel(m.money)}) открывается через системность, уверенность в своей ценности и готовность брать масштабнее задачи.\n\nВ минусе доход тормозят страх поднять чек и привычка откладывать важные шаги.`,
        },
        {
          id: 'soul_work',
          title: 'Кем работать для Души и самореализация',
          numbers: `${m.money} · ${m.c}`,
          content: `Сочетание ${arcanaLabel(m.money)} и ${arcanaLabel(m.c)} указывает на сферы, где важны самостоятельность, творческий подход и видимый результат для людей.\n\nТебе важно видеть смысл в том, что ты делаешь — тогда и доход, и вдохновение растут одновременно.`,
        },
        {
          id: 'money_40',
          title: 'Как меняются деньги и доход после 40 лет',
          numbers: `${m.c} · ${m.purposes.social}`,
          content: `Через энергии ${arcanaLabel(m.c)} и ${arcanaLabel(m.purposes.social)} финансовый рост с возрастом всё больше опирается на репутацию, опыт и масштаб мышления.\n\nСтавка на качество, личный бренд и долгосрочные проекты приносит самую устойчивую отдачу.`,
        },
      ],
    },
    {
      id: 'relations',
      emoji: '💕',
      title: 'Отношения и семья',
      subtitle: 'Любовный канал и детско-родительские сценарии',
      items: [
        {
          id: 'love_channel',
          title: 'Отношения в Матрице',
          numbers: `${m.d2}-${m.love}-${m.balance}`,
          content: `Твой канал отношений ${m.d2}-${m.love}-${m.balance} (энергия любви — ${arcanaLabel(m.love)}) притягивает партнёра, с которым важны искренность, эмоциональный отклик и взаимное уважение.\n\nНе соглашайся на полутона там, где тебе важны тепло и ясность.`,
        },
        {
          id: 'parents_kids',
          title: 'Детско-родительская карма',
          numbers: `${m.a}-${m.a1}-${m.a2}`,
          content: `Линия ${m.a}-${m.a1}-${m.a2} показывает важность здоровых границ и принятия собственного опыта без обид на прошлое.\n\nКогда ты выбираешь взрослую позицию и уважение к себе, отношения с близкими становятся заметно теплее.`,
        },
      ],
    },
    {
      id: 'karma',
      emoji: '🌀',
      title: 'Карма и род',
      subtitle: 'Кармический хвост, уроки 40 лет и родовые задачи',
      items: [
        {
          id: 'karmic_tail',
          title: 'Кармический хвост и задачи прошлых воплощений',
          numbers: m.karmicTail.join('-'),
          content: `Кармический хвост ${m.karmicTail.join('-')} — это зона главных жизненных уроков, где важно не повторять старые реакции на автомате.\n\nОсознанность, честность с собой и бережные границы переводят эту зону из слабости в мощную внутреннюю силу.`,
        },
        {
          id: 'spiritual_karma',
          title: 'Духовная карма и задача 40 лет',
          numbers: `${m.c} · ${m.purposes.spiritual}`,
          content: `Энергии ${arcanaLabel(m.c)} и ${arcanaLabel(m.purposes.spiritual)} напоминают о балансе между материальными целями и внутренним смыслом.\n\nЧем спокойнее ты относишься к переменам, тем быстрее находишь верные решения.`,
        },
        {
          id: 'ancestral',
          title: 'Родовые задачи до 7 колена',
          numbers: `М: ${m.f}/${m.h} · Ж: ${m.g}/${m.i}`,
          content: `По мужской линии (${m.f}/${m.h}) и женской линии (${m.g}/${m.i}) важно соединить силу действия с мягкостью и доверием.\n\nПринимая опыт рода с благодарностью, ты освобождаешь энергию для собственной счастливой жизни.`,
        },
      ],
    },
    {
      id: 'purpose',
      emoji: '🧭',
      title: 'Предназначение и прогноз по годам',
      subtitle: 'Личное, социальное, духовное и энергии лет',
      items: [
        {
          id: 'purposes',
          title: 'Предназначение',
          numbers: `${m.purposes.personal} · ${m.purposes.social} · ${m.purposes.spiritual} · ${m.purposes.planetary}`,
          content: `Личное предназначение ${arcanaLabel(m.purposes.personal)} помогает собрать себя и опору внутри, социальное ${arcanaLabel(m.purposes.social)} — реализоваться среди людей, а духовное ${arcanaLabel(m.purposes.spiritual)} — обрести внутреннюю гармонию.\n\nДвигайся шаг за шагом, не пытаясь решить все задачи за один день.`,
        },
        {
          id: 'years',
          title: 'Разбор по годам',
          numbers: m.yearlyEnergies.map((y) => `${y.age}л: ${y.energy}`).join(' · '),
          content: `Годовые энергии показывают, на чём лучше держать фокус в ближайшие периоды: где действовать активно, а где укреплять фундамент и отношения.\n\nСверяйся с энергией своего текущего возраста, чтобы двигаться в потоке без лишнего сопротивления.`,
        },
      ],
    },
    {
      id: 'health',
      emoji: '🌿',
      title: 'Карта здоровья',
      subtitle: 'Энергетика чакр и бережная профилактика',
      items: [
        {
          id: 'health_risks',
          title: 'Предрасположенность и психосоматика',
          numbers: `Итог: ${m.chakraTotal.physics}/${m.chakraTotal.energy}/${m.chakraTotal.emotions}`,
          content: `Итоговые показатели карты здоровья (${m.chakraTotal.physics} / ${m.chakraTotal.energy} / ${m.chakraTotal.emotions}) напоминают, что твоё самочувствие напрямую зависит от эмоционального фона и режима восстановления.\n\nСон, движение и вовремя прожитые эмоции поддерживают тело в отличном ресурсе.`,
        },
      ],
    },
  ];
}

function extractItemContent(raw: any): string {
  if (!raw || typeof raw !== 'object') return '';
  const candidates = [
    raw.content,
    raw.text,
    raw.description,
    raw.analysis,
    raw.body,
    raw.details,
    raw.summary,
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim().length > 15) {
      return val.trim();
    }
  }
  return '';
}

function mergeChaptersWithDefaults(
  parsedChapters: any[],
  defaults: MatrixChapter[]
): MatrixChapter[] {
  return defaults.map((defCh, chIdx) => {
    const matchedCh =
      parsedChapters.find((c) => c?.id === defCh.id) || parsedChapters[chIdx];
    const parsedItems = Array.isArray(matchedCh?.items) ? matchedCh.items : [];

    const mergedItems: MatrixSubItem[] = defCh.items.map((defItem, itemIdx) => {
      const matchedItem =
        parsedItems.find((it: any) => it?.id === defItem.id) || parsedItems[itemIdx];
      const extracted = extractItemContent(matchedItem);
      return {
        id: defItem.id,
        title:
          typeof matchedItem?.title === 'string' && matchedItem.title.trim()
            ? matchedItem.title.trim()
            : defItem.title,
        numbers:
          typeof matchedItem?.numbers === 'string' && matchedItem.numbers.trim()
            ? matchedItem.numbers.trim()
            : defItem.numbers,
        content: extracted || defItem.content,
      };
    });

    return {
      id: defCh.id,
      emoji: defCh.emoji,
      title:
        typeof matchedCh?.title === 'string' && matchedCh.title.trim()
          ? matchedCh.title.trim()
          : defCh.title,
      subtitle:
        typeof matchedCh?.subtitle === 'string' && matchedCh.subtitle.trim()
          ? matchedCh.subtitle.trim()
          : defCh.subtitle,
      items: mergedItems,
    };
  });
}

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId || userId === '00000000-0000-0000-0000-000000000001') {
    return NextResponse.json({ result: null }, { headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data } = await supabase
      .from('user_memory')
      .select('astro_summary')
      .eq('user_id', userId)
      .maybeSingle();

    return NextResponse.json(
      { result: data?.astro_summary?._matrix_chart || null },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ result: null }, { headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId,
      mode = 'self', // 'self' | 'other' | 'pair'
      isSelf = true,
      name = 'Ты',
      birthDate,
      partnerName = 'Партнёр',
      partnerBirthDate,
    } = body || {};

    const isPair = mode === 'pair';
    const effectiveIsSelf = !isPair && (mode === 'self' || isSelf);

    if (!birthDate) {
      return NextResponse.json({ error: 'Укажи дату рождения' }, { status: 400 });
    }
    if (isPair && !partnerBirthDate) {
      return NextResponse.json({ error: 'Укажи дату рождения партнёра' }, { status: 400 });
    }

    const cleanName = String(name || 'Ты').trim();
    const cleanPartnerName = String(partnerName || 'Партнёр').trim();
    const displayName = isPair ? `${cleanName} + ${cleanPartnerName}` : cleanName;

    const cacheKey = isPair
      ? `pair|v1|${String(birthDate).trim()}|${String(partnerBirthDate).trim()}`
      : `v1|${String(birthDate).trim()}`;
    const isRealUser = Boolean(userId) && userId !== '00000000-0000-0000-0000-000000000001';

    // 1. Проверка кэша (только если все главы и пункты реально заполнены текстом)
    if (isRealUser) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data: mem } = await supabase
          .from('user_memory')
          .select('astro_summary')
          .eq('user_id', userId)
          .maybeSingle();

        const cached: DestinyMatrixResult | undefined = mem?.astro_summary?._matrix_cache?.[cacheKey];
        if (cached && hasValidChapters(cached.chapters)) {
          return NextResponse.json({
            result: { ...cached, person_name: displayName },
            cached: true,
          });
        }
      } catch {
        // продолжаем расчёт
      }
    }

    // 2. Списываем разбор только для нового расчёта
    const limitCheck = await consumeReadingOrCheckLimit(userId);
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error: limitCheck.error,
          code: limitCheck.code,
          limitReached: limitCheck.code === 'NO_CREDITS',
        },
        { status: limitCheck.status }
      );
    }

    // 3. Честный расчёт Матрицы
    const m = isPair
      ? calculateCompatibilityMatrix(birthDate, partnerBirthDate)
      : calculateDestinyMatrix(birthDate);

    const summaryLine = isPair
      ? buildCompatibilityMatrixSummaryText(m, cleanName, cleanPartnerName)
      : buildMatrixSummaryText(m);

    const defaultChapters = isPair
      ? buildDefaultPairChapters(m, cleanName, cleanPartnerName)
      : buildDefaultPersonalChapters(m, cleanName);

    let result: DestinyMatrixResult = {
      person_name: displayName,
      birth_date: isPair ? `${birthDate} + ${partnerBirthDate}` : birthDate,
      is_pair: isPair,
      short_summary: isPair
        ? `Матрица совместимости ${displayName}: главная энергия встречи — ${m.a} (${ARCANA_NAMES[m.a]}), зона комфорта пары — ${m.e} (${ARCANA_NAMES[m.e]}), кармический урок — ${m.karmicTail.join('-')}.`
        : `Матрица судьбы для ${cleanName}: главный талант — ${m.a} (${ARCANA_NAMES[m.a]}), зона комфорта — ${m.e} (${ARCANA_NAMES[m.e]}), кармический хвост — ${m.karmicTail.join('-')}.`,
      matrix: m,
      chapters: defaultChapters,
      created_at: new Date().toISOString(),
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const promptText = isPair
          ? [
              'Ты LUNÉA — чуткий, глубокий специалист по Матрице совместимости и психологии отношений.',
              'КРИТИЧЕСКИ ВАЖНО:',
              '- Все числа Матрицы совместимости ниже уже точно рассчитаны. ЗАПРЕЩЕНО менять цифры или придумывать другие Арканы.',
              '- Пиши живо, тепло, конкретно и без канцелярита (на «ты»).',
              '- В КАЖДОМ объекте внутри items ОБЯЗАТЕЛЬНО заполни поле "content" — 2 содержательных абзаца (что значат эти цифры для пары, плюс/минус и практический совет).',
              '',
              `РАССЧИТАННАЯ МАТРИЦА ПАРЫ: ${summaryLine}.`,
              '',
              'Верни ТОЛЬКО валидный JSON строго такой структуры:',
              '{',
              '  "short_summary": "яркое резюме союза на 2–3 предложения",',
              '  "chapters": [',
              '    {',
              '      "id": "meeting", "emoji": "✨", "title": "...", "subtitle": "...",',
              '      "items": [',
              '        { "id": "why_met", "title": "...", "numbers": "...", "content": "подробный текст на 2 абзаца..." }',
              '      ]',
              '    }',
              '  ]',
              '}',
              '',
              'Список всех 6 глав и всех их items (у каждого item обязательно id, title, numbers, content):',
              `1. id: "meeting", emoji: "✨", title: "Смысл встречи и задачи пары", subtitle: "Для чего встретились, цели внутри союза и в социуме"`,
              `   - id: "why_met", title: "Для чего вы встретились", numbers: "${m.a} · ${m.b}"`,
              `   - id: "pair_tasks", title: "Задачи и цели внутри пары", numbers: "${m.e} · ${m.purposes.personal}"`,
              `   - id: "social_purpose", title: "Задача и предназначение пары для социума", numbers: "${m.purposes.social} · ${m.purposes.spiritual}"`,
              `2. id: "resources", emoji: "🔋", title: "Ресурсы и наполнение", subtitle: "Точка силы пары, духовная близость и быт"`,
              `   - id: "pair_resources", title: "Ресурсы пары и от чего наполняется союз", numbers: "${m.e} · ${m.a} · ${m.c}"`,
              `   - id: "spiritual_life", title: "Духовная близость, цели, планы и быт пары", numbers: "${m.b} · ${m.purposes.sky} · ${m.purposes.earth}"`,
              `3. id: "roles", emoji: "💃", title: "Роли мужчины и женщины", subtitle: "Как ведёт себя каждый и что важно проработать"`,
              `   - id: "man_role", title: "Как ведёт себя мужчина и что ему важно проработать", numbers: "${m.f} · ${m.h} · ${m.purposes.maleLine}"`,
              `   - id: "woman_role", title: "Как ведёт себя женщина и что ей важно проработать", numbers: "${m.g} · ${m.i} · ${m.purposes.femaleLine}"`,
              `4. id: "love_money", emoji: "💕", title: "Отношения и деньги в паре", subtitle: "Любовный и финансовый каналы союза"`,
              `   - id: "pair_relations", title: "Отношения в паре", numbers: "${m.d2}-${m.love}-${m.balance}"`,
              `   - id: "pair_money", title: "Деньги в паре", numbers: "${m.c2}-${m.balance}-${m.money}"`,
              `5. id: "karma", emoji: "🌀", title: "Карма и сложности союза", subtitle: "Кармические уроки, риски и точка расставания"`,
              `   - id: "pair_problems", title: "Задачи, проблемы и сложности в паре", numbers: "${m.d} · ${m.c}"`,
              `   - id: "pair_karma", title: "Кармические уроки и негативная карма", numbers: "${m.karmicTail.join('-')}"`,
              `   - id: "breakup_reason", title: "Возможная причина расставания на уровне души", numbers: "${m.d2}-${m.d1}-${m.d}"`,
              `6. id: "family", emoji: "👨‍👩‍👧", title: "Семья и дети", subtitle: "Партнёры как родители и уроки от детей"`,
              `   - id: "as_parents", title: "Партнёры как родители", numbers: "${m.a}-${m.a1}-${m.a2}"`,
              `   - id: "kids_lesson", title: "Чему дети придут научить эту пару", numbers: "${m.b}-${m.b1}-${m.b2}"`,
            ].join('\n')
          : [
              'Ты LUNÉA — чуткий, глубокий специалист по Матрице судьбы и психологии.',
              'КРИТИЧЕСКИ ВАЖНО:',
              '- Все числа Матрицы ниже уже точно рассчитаны. ЗАПРЕЩЕНО менять цифры или придумывать другие Арканы.',
              '- Пиши живо, тепло, конкретно и понятным языком (на «ты»), без канцелярита и без фраз «как ИИ».',
              '- В КАЖДОМ объекте внутри items ОБЯЗАТЕЛЬНО заполни поле "content" — 2 содержательных абзаца (что значит цифра, плюс/минус и практический совет).',
              '',
              `Имя: ${cleanName}.`,
              `РАССЧИТАННАЯ МАТРИЦА: ${summaryLine}.`,
              `Карта здоровья (итог): Физика ${m.chakraTotal.physics}, Энергия ${m.chakraTotal.energy}, Эмоции ${m.chakraTotal.emotions}.`,
              '',
              'Верни ТОЛЬКО валидный JSON строго такой структуры:',
              '{',
              '  "short_summary": "яркое резюме матрицы на 2–3 предложения",',
              '  "chapters": [',
              '    {',
              '      "id": "personality", "emoji": "✨", "title": "...", "subtitle": "...",',
              '      "items": [',
              '        { "id": "talents", "title": "...", "numbers": "...", "content": "подробный текст на 2 абзаца..." }',
              '      ]',
              '    }',
              '  ]',
              '}',
              '',
              'Список всех 6 глав и всех их items (у каждого item обязательно id, title, numbers, content):',
              `1. id: "personality", emoji: "✨", title: "Личность, таланты и ресурс", subtitle: "Характер, зона комфорта, ресурс и программы"`,
              `   - id: "talents", title: "Личные качества и 3 таланта", numbers: "${m.a} · ${m.b} · ${m.c}"`,
              `   - id: "comfort", title: "Точка душевного комфорта", numbers: "${m.e}"`,
              `   - id: "resource", title: "Что открывает блага и ресурс", numbers: "${m.a} · ${m.e} · ${m.c}"`,
              `   - id: "programs", title: "Ключевые программы матрицы", numbers: "${m.a}-${m.b}-${m.e}"`,
              `2. id: "money", emoji: "💼", title: "Деньги, карьера и самореализация", subtitle: "Денежный канал, дело для души и рост дохода"`,
              `   - id: "money_channel", title: "Деньги в Матрице", numbers: "${m.c2}-${m.balance}-${m.money}"`,
              `   - id: "soul_work", title: "Кем работать для Души и самореализация", numbers: "${m.money} · ${m.c}"`,
              `   - id: "money_40", title: "Как меняются деньги и доход после 40 лет", numbers: "${m.c} · ${m.purposes.social}"`,
              `3. id: "relations", emoji: "💕", title: "Отношения и семья", subtitle: "Любовный канал и детско-родительские сценарии"`,
              `   - id: "love_channel", title: "Отношения в Матрице", numbers: "${m.d2}-${m.love}-${m.balance}"`,
              `   - id: "parents_kids", title: "Детско-родительская карма", numbers: "${m.a}-${m.a1}-${m.a2}"`,
              `4. id: "karma", emoji: "🌀", title: "Карма и род", subtitle: "Кармический хвост, уроки 40 лет и родовые задачи"`,
              `   - id: "karmic_tail", title: "Кармический хвост и задачи прошлых воплощений", numbers: "${m.karmicTail.join('-')}"`,
              `   - id: "spiritual_karma", title: "Духовная карма и задача 40 лет", numbers: "${m.c} · ${m.purposes.spiritual}"`,
              `   - id: "ancestral", title: "Родовые задачи до 7 колена", numbers: "М: ${m.f}/${m.h} · Ж: ${m.g}/${m.i}"`,
              `5. id: "purpose", emoji: "🧭", title: "Предназначение и прогноз по годам", subtitle: "Личное, социальное, духовное и энергии лет"`,
              `   - id: "purposes", title: "Предназначение", numbers: "${m.purposes.personal} · ${m.purposes.social} · ${m.purposes.spiritual} · ${m.purposes.planetary}"`,
              `   - id: "years", title: "Разбор по годам", numbers: "${m.yearlyEnergies.map((y) => `${y.age}л: ${y.energy}`).join(' · ')}"`,
              `6. id: "health", emoji: "🌿", title: "Карта здоровья", subtitle: "Энергетика чакр и бережная профилактика"`,
              `   - id: "health_risks", title: "Предрасположенность и психосоматика", numbers: "Итог: ${m.chakraTotal.physics}/${m.chakraTotal.energy}/${m.chakraTotal.emotions}"`,
            ].join('\n');

        const aiRes = await fetchGeminiWithFallback(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
            geminiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              generationConfig: {
                temperature: 0.65,
                maxOutputTokens: 8192,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: 'OBJECT',
                  properties: {
                    short_summary: { type: 'STRING' },
                    chapters: {
                      type: 'ARRAY',
                      items: {
                        type: 'OBJECT',
                        properties: {
                          id: { type: 'STRING' },
                          emoji: { type: 'STRING' },
                          title: { type: 'STRING' },
                          subtitle: { type: 'STRING' },
                          items: {
                            type: 'ARRAY',
                            items: {
                              type: 'OBJECT',
                              properties: {
                                id: { type: 'STRING' },
                                title: { type: 'STRING' },
                                numbers: { type: 'STRING' },
                                content: { type: 'STRING' },
                              },
                              required: ['id', 'title', 'numbers', 'content'],
                            },
                          },
                        },
                        required: ['id', 'emoji', 'title', 'subtitle', 'items'],
                      },
                    },
                  },
                  required: ['short_summary', 'chapters'],
                },
              },
            }),
          }
        );

        if (aiRes.ok) {
          const aiJson = await aiRes.json();
          const parts = Array.isArray(aiJson?.candidates?.[0]?.content?.parts)
            ? aiJson.candidates[0].content.parts
            : [];
          const rawText = parts
            .filter((p: any) => !p?.thought && typeof p?.text === 'string')
            .map((p: any) => p.text)
            .join('\n')
            .trim();
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            const merged =
              Array.isArray(parsed.chapters) && parsed.chapters.length > 0
                ? mergeChaptersWithDefaults(parsed.chapters, defaultChapters)
                : defaultChapters;

            result = {
              person_name: displayName,
              birth_date: isPair ? `${birthDate} + ${partnerBirthDate}` : birthDate,
              is_pair: isPair,
              short_summary: parsed.short_summary || result.short_summary,
              matrix: m,
              chapters: merged,
              created_at: new Date().toISOString(),
            };
          }
        }
      } catch {
        // оставляем defaultChapters с расчётными данными
      }
    }

    if (isRealUser) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data: mem } = await supabase
          .from('user_memory')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();

        const prevAstro =
          mem?.astro_summary && typeof mem.astro_summary === 'object' ? mem.astro_summary : {};
        const prevCache =
          prevAstro._matrix_cache && typeof prevAstro._matrix_cache === 'object'
            ? prevAstro._matrix_cache
            : {};

        await supabase.from('user_memory').upsert({
          user_id: userId,
          astro_summary: {
            ...prevAstro,
            ...(effectiveIsSelf
              ? {
                  _matrix_chart: result,
                  _matrix_summary: summaryLine,
                }
              : {}),
            _matrix_cache: {
              ...prevCache,
              [cacheKey]: result,
            },
          },
          facts: mem?.facts || [],
          recent_tarot: mem?.recent_tarot || [],
          mood_history: mem?.mood_history || [],
          relationships_context: mem?.relationships_context || [],
          updated_at: new Date().toISOString(),
        });
      } catch {
        // не ломаем ответ
      }
    }

    return NextResponse.json({ result });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Matrix error' },
      { status: 500 }
    );
  }
}