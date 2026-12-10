'use client';

import React, { useEffect, useState } from 'react';
import { ScreenshotAnalysisResult, UserProfile } from '@/types/lunea';
import { CompatibilitySection } from '@/app/api/relations/compatibility/route';

interface RelationsScreenProps {
  user: UserProfile;
  onUserUpdate: (u: UserProfile) => void;
  onOpenPaywall: () => void;
  onDiscussInChat: (promptText: string) => void;
}

interface SavedPair {
  id: string;
  partner_name: string;
  partner_birth_date: string;
  score: number;
  analysis?: {
    is_custom_pair?: boolean;
    person1_name?: string;
    person1_birth_date?: string;
    person2_name?: string;
    user_sign?: string;
    partner_sign?: string;
    short_summary?: string;
    attraction?: string;
    conflict_trigger?: string;
    closeness_tip?: string;
    sections?: CompatibilitySection[];
  };
}

interface HistoryItem {
  id: string;
  user_note?: string | null;
  ai_result: ScreenshotAnalysisResult;
  created_at: string;
}

interface UploadedScreenshot {
  id: string;
  fileName: string;
  mimeType: string;
  base64Data: string;
  previewUrl: string;
}

const MAX_SCREENSHOTS = 5;

const LOADING_STEPS = [
  'Читаю сообщения на скриншотах...',
  'Анализирую интонацию, паузы и подтекст...',
  'Сверяю с твоим контекстом и памятью LUNÉA...',
  'Подбираю 3 бережных варианта ответа...',
];

const COMPAT_LOADING_STEPS = [
  'Сопоставляю знаки, стихии и даты рождения...',
  'Смотрю химию, страсть и эмоциональную близость...',
  'Оцениваю совместимость в семье, быту и бизнесе...',
  'Собираю подробный разбор пары по 6 сферам...',
];

function compressImageToJpegBase64(
  file: File,
  maxSide = 1100,
  quality = 0.72
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const scale = maxSide / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        URL.revokeObjectURL(objectUrl);
        resolve({ base64, mimeType: 'image/jpeg' });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Не удалось прочитать изображение'));
    };

    img.src = objectUrl;
  });
}

export default function RelationsScreen({
  user,
  onUserUpdate,
  onOpenPaywall,
  onDiscussInChat,
}: RelationsScreenProps) {
  const [subTab, setSubTab] = useState<'screenshot' | 'compatibility'>(
    'screenshot'
  );

  // Состояние разбора скриншотов (до 5 штук)
  const [screenshots, setScreenshots] = useState<UploadedScreenshot[]>([]);
  const [userNote, setUserNote] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [result, setResult] = useState<ScreenshotAnalysisResult | null>(null);
  const [activeNote, setActiveNote] = useState('');
  const [aiDebug, setAiDebug] = useState('');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Состояние совместимости: Моя пара / Другая пара
  const [compatMode, setCompatMode] = useState<'self' | 'other'>('self');
  const [customPairType, setCustomPairType] = useState<'wm' | 'ww' | 'mm'>(
    'wm'
  );

  // Поля для «Моя пара»
  const [partnerName, setPartnerName] = useState('');
  const [partnerBirthDate, setPartnerBirthDate] = useState('1997-08-14');
  const [partnerBirthTime, setPartnerBirthTime] = useState('');
  const [partnerBirthCity, setPartnerBirthCity] = useState('');

  // Поля для «Другая пара»
  const [womanName, setWomanName] = useState('');
  const [womanBirthDate, setWomanBirthDate] = useState('1999-05-15');
  const [womanBirthTime, setWomanBirthTime] = useState('');
  const [womanBirthCity, setWomanBirthCity] = useState('');

  const [manName, setManName] = useState('');
  const [manBirthDate, setManBirthDate] = useState('1997-08-14');
  const [manBirthTime, setManBirthTime] = useState('');
  const [manBirthCity, setManBirthCity] = useState('');

  const [compatLoading, setCompatLoading] = useState(false);
  const [compatLoadingStep, setCompatLoadingStep] = useState(0);
  const [currentSelfPair, setCurrentSelfPair] = useState<SavedPair | null>(
    null
  );
  const [currentOtherPair, setCurrentOtherPair] = useState<SavedPair | null>(
    null
  );
  const [pairs, setPairs] = useState<SavedPair[]>([]);
  const [expandedCompatIds, setExpandedCompatIds] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    if (!analyzing) {
      setLoadingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingStep((prev) => (prev + 1) % LOADING_STEPS.length);
    }, 3500);
    return () => clearInterval(timer);
  }, [analyzing]);

  useEffect(() => {
    if (!compatLoading) {
      setCompatLoadingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setCompatLoadingStep((prev) => (prev + 1) % COMPAT_LOADING_STEPS.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [compatLoading]);

  const loadHistory = () => {
    fetch(`/api/relations/screenshot?userId=${encodeURIComponent(user.id)}`, {
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.history)) setHistory(d.history);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
    fetch(`/api/relations/compatibility?userId=${encodeURIComponent(user.id)}`, {
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.pairs)) setPairs(d.pairs);
      })
      .catch(() => {});
  }, [user.id]);

  const handleResetNew = () => {
    setScreenshots([]);
    setUserNote('');
    setResult(null);
    setActiveNote('');
    setAiDebug('');
    setErrorMsg('');
  };

  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setErrorMsg('');
    setAiDebug('');

    const slotsLeft = MAX_SCREENSHOTS - screenshots.length;
    if (slotsLeft <= 0) {
      setErrorMsg(`Можно загрузить максимум ${MAX_SCREENSHOTS} скриншотов`);
      return;
    }

    const toProcess = files.slice(0, slotsLeft);
    const added: UploadedScreenshot[] = [];

    for (const file of toProcess) {
      const previewUrl = URL.createObjectURL(file);
      try {
        const compressed = await compressImageToJpegBase64(file);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          mimeType: compressed.mimeType,
          base64Data: compressed.base64,
          previewUrl,
        });
      } catch {
        const raw = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const str = String(reader.result || '');
            resolve(str.includes(',') ? str.split(',')[1] : str);
          };
          reader.readAsDataURL(file);
        });
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          mimeType: file.type || 'image/png',
          base64Data: raw,
          previewUrl,
        });
      }
    }

    setScreenshots((prev) => [...prev, ...added].slice(0, MAX_SCREENSHOTS));
  };

  const handleRemoveScreenshot = (id: string) => {
    setScreenshots((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAnalyzeScreenshot = async () => {
    setErrorMsg('');
    setAiDebug('');
    setResult(null);
    setAnalyzing(true);
    try {
      const res = await fetch('/api/relations/screenshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          user,
          fileName: screenshots[0]?.fileName || '',
          images: screenshots.map((s) => ({
            mimeType: s.mimeType,
            base64Data: s.base64Data,
          })),
          userNote,
        }),
      });

      const rawText = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.status === 413
            ? 'Файлы слишком тяжёлые — попробуй загрузить на 1–2 скриншота меньше'
            : `Ошибка сервера (${res.status}). Попробуй ещё раз.`
        );
      }

      if (res.status === 402 || data?.error === 'PAYWALL_REQUIRED') {
        onOpenPaywall();
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error || 'Не удалось разобрать скриншоты');
      }

      setResult(data.analysis);
      setActiveNote(userNote);
      if (data.usedAi === false && data.aiDebug) {
        setAiDebug(data.aiDebug);
      }
      if (data.user) onUserUpdate(data.user);
      loadHistory();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка разбора');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCopyReply = async (key: string, text: string) => {
    await navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleOpenInChat = () => {
    if (!result) return;
    const contextMessage = [
      'Давай обсудим мой последний разбор переписки.',
      activeNote ? `Контекст: ${activeNote}.` : '',
      `Суть разбора: ${result.what_is_happening}`,
      `На что обратить внимание: ${result.what_to_notice}`,
      'Помоги мне спокойно разобраться, как лучше поступить дальше.',
    ]
      .filter(Boolean)
      .join('\n');
    onDiscussInChat(contextMessage);
  };

  const handleCheckCompatibility = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const isCustomPair = compatMode === 'other';

    if (isCustomPair) {
      if (
        !womanName.trim() ||
        !womanBirthDate ||
        !manName.trim() ||
        !manBirthDate
      ) {
        setErrorMsg('Укажи имена и даты рождения обоих людей');
        return;
      }
    } else if (!partnerName.trim() || !partnerBirthDate) {
      setErrorMsg('Укажи имя и дату рождения партнёра');
      return;
    }

    setCompatLoading(true);
    setExpandedCompatIds({});
    try {
      const payload = isCustomPair
        ? {
            userId: user.id,
            isCustomPair: true,
            pairType: customPairType,
            person1Name: womanName.trim(),
            person1BirthDate: womanBirthDate,
            person1BirthTime: womanBirthTime,
            person1BirthCity: womanBirthCity,
            partnerName: manName.trim(),
            partnerBirthDate: manBirthDate,
            partnerBirthTime: manBirthTime,
            partnerBirthCity: manBirthCity,
          }
        : {
            userId: user.id,
            isCustomPair: false,
            userBirthDate: user.birth_date,
            partnerName: partnerName.trim(),
            partnerBirthDate,
            partnerBirthTime,
            partnerBirthCity,
          };

      const res = await fetch('/api/relations/compatibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка расчёта');

      if (isCustomPair) {
        setCurrentOtherPair(data.pair);
        setWomanName('');
        setManName('');
      } else {
        setCurrentSelfPair(data.pair);
        setPartnerName('');
      }
      setPairs((prev) => [data.pair, ...prev]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка совместимости');
    } finally {
      setCompatLoading(false);
    }
  };

  const toggleCompatSection = (id: string) => {
    setExpandedCompatIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const remainingDeep =
    user.free_deep_readings_left + user.paid_deep_readings_left;

  const selfPairs = pairs.filter((p) => !p.analysis?.is_custom_pair);
  const otherPairs = pairs.filter((p) => Boolean(p.analysis?.is_custom_pair));
  const activePair = compatMode === 'self' ? currentSelfPair : currentOtherPair;
  const activeSavedList = compatMode === 'self' ? selfPairs : otherPairs;

  return (
    <div className="space-y-4">
      {/* Переключатель вкладок внутри «Отношения» */}
      <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#141833] border border-[#E6C27A]/15">
        <button
          type="button"
          onClick={() => setSubTab('screenshot')}
          className={`py-2.5 rounded-xl text-xs font-medium transition-all ${
            subTab === 'screenshot'
              ? 'lunea-gold-btn'
              : 'text-[#9DA3C2] hover:text-[#F7F5F0]'
          }`}
        >
          💬 Разбор скриншота
        </button>
        <button
          type="button"
          onClick={() => setSubTab('compatibility')}
          className={`py-2.5 rounded-xl text-xs font-medium transition-all ${
            subTab === 'compatibility'
              ? 'lunea-gold-btn'
              : 'text-[#9DA3C2] hover:text-[#F7F5F0]'
          }`}
        >
          💞 Совместимость
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl px-3.5 h-[42px] text-xs text-[#D98A9C] bg-[#D98A9C]/10 border border-[#D98A9C]/30">
          {errorMsg}
        </div>
      )}

      {aiDebug && (
        <div className="rounded-xl px-3.5 py-2 text-[11px] text-[#E6C27A] bg-[#E6C27A]/10 border border-[#E6C27A]/30">
          ⚠️ Режим резервного ответа: {aiDebug}
        </div>
      )}

      {subTab === 'screenshot' && (
        <div className="space-y-4">
          <section className="lunea-card rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#F7F5F0]">
                Разбор переписки за 15 сек
              </h2>
              <div className="flex items-center gap-2 shrink-0">
                {(screenshots.length > 0 || result) && !analyzing && (
                  <button
                    type="button"
                    onClick={handleResetNew}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-[#E6C27A]/15 border border-[#E6C27A]/40 text-[#E6C27A]"
                  >
                    + Новый разбор
                  </button>
                )}
                <span className="text-[11px] text-[#E6C27A]">
                  {user.plan_code === 'free'
                    ? `Доступно: ${remainingDeep}`
                    : 'Безлимит'}
                </span>
              </div>
            </div>

            {screenshots.length === 0 ? (
              <label className="block cursor-pointer rounded-2xl border border-dashed border-[#E6C27A]/40 bg-[#0B0D1E]/70 p-4 text-center hover:border-[#E6C27A]">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={analyzing}
                  onChange={handleFilesChange}
                  className="hidden"
                />
                <div className="py-2 space-y-1">
                  <p className="text-2xl">📸</p>
                  <p className="text-xs font-medium text-[#F7F5F0]">
                    Загрузи до {MAX_SCREENSHOTS} скриншотов переписки
                  </p>
                  <p className="text-[11px] text-[#9DA3C2]">
                    По порядку диалога · списывается как 1 разбор
                  </p>
                </div>
              </label>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#E6C27A]/40 bg-[#0B0D1E]/70 p-3 space-y-2.5">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {screenshots.map((shot, idx) => (
                    <div
                      key={shot.id}
                      className="relative shrink-0 w-20 h-32 rounded-xl overflow-hidden border border-white/15 bg-black/40"
                    >
                      <img
                        src={shot.previewUrl}
                        alt={`Скриншот ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-1 left-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/75 text-[#E6C27A]">
                        {idx + 1}
                      </span>
                      {!analyzing && !result && (
                        <button
                          type="button"
                          onClick={() => handleRemoveScreenshot(shot.id)}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white text-[11px] flex items-center justify-center"
                          title="Удалить"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}

                  {screenshots.length < MAX_SCREENSHOTS &&
                    !analyzing &&
                    !result && (
                      <label className="shrink-0 w-20 h-32 rounded-xl border border-dashed border-[#E6C27A]/40 bg-[#141833]/60 flex flex-col items-center justify-center cursor-pointer text-center px-1 hover:border-[#E6C27A]">
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleFilesChange}
                          className="hidden"
                        />
                        <span className="text-lg text-[#E6C27A]">+</span>
                        <span className="text-[10px] text-[#9DA3C2] leading-tight mt-0.5">
                          Добавить ещё
                        </span>
                      </label>
                    )}
                </div>
                <p className="text-[11px] text-[#9DA3C2]">
                  Загружено: {screenshots.length} из {MAX_SCREENSHOTS} ·
                  списывается как 1 разбор
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs text-[#9DA3C2] mb-1">
                1 строчка контекста (кто он и что сейчас происходит)
              </label>
              <input
                type="text"
                disabled={analyzing}
                value={userNote}
                onChange={(e) => setUserNote(e.target.value)}
                placeholder="Например: общаемся месяц, вчера пропал на 18 часов и ответил сухо"
                className="w-full rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/20 px-3.5 h-[42px] text-xs text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A] disabled:opacity-60"
              />
            </div>

            <button
              type="button"
              disabled={analyzing}
              onClick={handleAnalyzeScreenshot}
              className="w-full py-3.5 rounded-2xl lunea-gold-btn text-xs disabled:opacity-70 flex items-center justify-center gap-2"
            >
              {analyzing ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-[#0B0D1E]/30 border-t-[#0B0D1E] animate-spin" />
                  <span>Разбираю переписку...</span>
                </>
              ) : (
                'Разобрать переписку и дать 3 ответа ✨'
              )}
            </button>
          </section>

          {analyzing && (
            <section className="lunea-card rounded-2xl p-5 text-center space-y-3 border border-[#E6C27A]/30">
              <div className="relative w-12 h-12 mx-auto flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-[#E6C27A]/20 border-t-[#E6C27A] animate-spin" />
                <span className="text-lg">🌙</span>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-medium text-[#F7F5F0] animate-pulse">
                  {LOADING_STEPS[loadingStep]}
                </p>
                <p className="text-[11px] text-[#9DA3C2]">
                  Обычно занимает 10–20 секунд · не закрывай экран
                </p>
              </div>

              <div className="w-full h-1.5 rounded-full bg-[#0B0D1E] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#E6C27A] to-[#D98A9C] transition-all duration-700"
                  style={{
                    width: `${((loadingStep + 1) / LOADING_STEPS.length) * 90}%`,
                  }}
                />
              </div>
            </section>
          )}

          {result && !analyzing && (
            <section className="lunea-card rounded-2xl p-4 space-y-3.5">
              <div className="space-y-1">
                <span className="text-[11px] uppercase tracking-wider text-[#E6C27A]">
                  1. Поддержка
                </span>
                <p className="text-sm text-[#F7F5F0] leading-relaxed whitespace-pre-line">
                  {result.support}
                </p>
              </div>

              <div className="space-y-1 pt-2 border-t border-white/10">
                <span className="text-[11px] uppercase tracking-wider text-[#E6C27A]">
                  2. Что происходит на самом деле
                </span>
                <p className="text-sm text-[#9DA3C2] leading-relaxed whitespace-pre-line">
                  {result.what_is_happening}
                </p>
              </div>

              <div className="space-y-1 pt-2 border-t border-white/10">
                <span className="text-[11px] uppercase tracking-wider text-[#D98A9C]">
                  3. На что обратить внимание
                </span>
                <p className="text-sm text-[#F5DFB0] leading-relaxed whitespace-pre-line">
                  {result.what_to_notice}
                </p>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <span className="text-[11px] uppercase tracking-wider text-[#E6C27A] block">
                  4. Варианты ответа
                </span>

                {(
                  [
                    {
                      key: 'soft',
                      title: 'Мягкий и открытый',
                      text: result.replies.soft,
                    },
                    {
                      key: 'boundaries',
                      title: 'Спокойный с границами',
                      text: result.replies.boundaries,
                    },
                    {
                      key: 'flirt',
                      title: 'Лёгкий флирт',
                      text: result.replies.flirt,
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl bg-[#0B0D1E]/85 border border-white/10 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#E6C27A]">
                        {item.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyReply(item.key, item.text)}
                        className="text-[11px] px-2 py-0.5 rounded bg-white/10 text-[#F7F5F0]"
                      >
                        {copiedKey === item.key
                          ? 'Скопировано ✓'
                          : 'Копировать'}
                      </button>
                    </div>
                    <p className="text-sm text-[#F7F5F0] leading-relaxed">
                      «{item.text}»
                    </p>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleOpenInChat}
                  className="w-full py-3 rounded-xl bg-[#D98A9C]/20 border border-[#D98A9C]/40 text-xs font-medium text-[#F7F5F0]"
                >
                  💬 Обсудить этот разбор в чате с LUNÉA
                </button>
                <button
                  type="button"
                  onClick={handleResetNew}
                  className="w-full py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs text-[#9DA3C2]"
                >
                  + Загрузить новую переписку
                </button>
              </div>
            </section>
          )}

          {history.length > 0 && (
            <section className="lunea-card rounded-2xl p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#F7F5F0]">
                История разборов ({history.length})
              </p>
              <div className="space-y-2">
                {history.map((item) => {
                  const dateLabel = item.created_at
                    ? new Date(item.created_at).toLocaleDateString('ru-RU', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setResult(item.ai_result);
                        setActiveNote(item.user_note || '');
                        setAiDebug('');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="w-full text-left rounded-xl bg-[#0B0D1E]/75 border border-white/10 p-3 space-y-1 hover:border-[#E6C27A]/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#F7F5F0] truncate">
                          {item.user_note || 'Разбор переписки'}
                        </span>
                        <span className="text-[10px] text-[#9DA3C2] shrink-0">
                          {dateLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9DA3C2] line-clamp-2">
                        {item.ai_result?.what_is_happening || ''}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {subTab === 'compatibility' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCheckCompatibility}
            className="lunea-card rounded-2xl p-4 space-y-3"
          >
            {/* Переключатель: Моя пара / Другая пара */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0B0D1E] border border-white/10">
              <button
                type="button"
                disabled={compatLoading}
                onClick={() => {
                  setCompatMode('self');
                  setErrorMsg('');
                  setExpandedCompatIds({});
                }}
                className={`py-2 rounded-lg text-xs font-medium transition-all ${
                  compatMode === 'self'
                    ? 'bg-[#E6C27A]/20 text-[#E6C27A] border border-[#E6C27A]/40'
                    : 'text-[#9DA3C2]'
                }`}
              >
                💞 Моя пара
              </button>
              <button
                type="button"
                disabled={compatLoading}
                onClick={() => {
                  setCompatMode('other');
                  setErrorMsg('');
                  setExpandedCompatIds({});
                }}
                className={`py-2 rounded-lg text-xs font-medium transition-all ${
                  compatMode === 'other'
                    ? 'bg-[#E6C27A]/20 text-[#E6C27A] border border-[#E6C27A]/40'
                    : 'text-[#9DA3C2]'
                }`}
              >
                👥 Другая пара
              </button>
            </div>

            {compatMode === 'self' ? (
              <>
                <p className="text-xs text-[#9DA3C2]">
                  Разберём любовь, страсть, семью, бизнес и главные триггеры в
                  общении.
                </p>

                <div>
                  <label className="block text-xs text-[#9DA3C2] mb-1">
                    Имя партнёра / человека
                  </label>
                  <input
                    type="text"
                    required
                    disabled={compatLoading}
                    value={partnerName}
                    onChange={(e) => setPartnerName(e.target.value)}
                    placeholder="Например, Артём"
                    className="block w-full min-w-0 max-w-full appearance-none rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/20 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#9DA3C2] mb-1">
                    Дата рождения партнёра
                  </label>
                  <input
                    type="date"
                    required
                    disabled={compatLoading}
                    value={partnerBirthDate}
                    onChange={(e) => setPartnerBirthDate(e.target.value)}
                    className="block w-full min-w-0 max-w-full appearance-none rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/20 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 items-end">
                  <div>
                    <label className="block text-xs text-[#9DA3C2] mb-1">
                      Время (опц.)
                    </label>
                    <input
                      type="time"
                      disabled={compatLoading}
                      value={partnerBirthTime}
                      onChange={(e) => setPartnerBirthTime(e.target.value)}
                      className="block w-full min-w-0 max-w-full appearance-none rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/20 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#9DA3C2] mb-1">
                      Город (опц.)
                    </label>
                    <input
                      type="text"
                      disabled={compatLoading}
                      value={partnerBirthCity}
                      onChange={(e) => setPartnerBirthCity(e.target.value)}
                      placeholder="Минск"
                      className="block w-full min-w-0 max-w-full appearance-none rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/20 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                    />
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#9DA3C2]">
                  Проверь совместимость любой другой пары — в любви, дружбе или
                  бизнесе.
                </p>

                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0B0D1E] border border-white/10">
                  {(
                    [
                      { key: 'wm', label: '👩 + 👨' },
                      { key: 'ww', label: '👩 + 👩' },
                      { key: 'mm', label: '👨 + 👨' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      disabled={compatLoading}
                      onClick={() => setCustomPairType(item.key)}
                      className={`py-1.5 rounded-lg text-xs font-medium transition-all ${
                        customPairType === item.key
                          ? 'bg-[#E6C27A]/20 text-[#E6C27A] border border-[#E6C27A]/40'
                          : 'text-[#9DA3C2]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {/* Первый человек */}
                <div className="rounded-xl bg-[#0B0D1E]/75 border border-white/10 p-3 space-y-2.5">
                  <p className="text-[11px] font-semibold text-[#D98A9C]">
                    {customPairType === 'mm'
                      ? '👨 Мужчина 1'
                      : customPairType === 'ww'
                        ? '👩 Женщина 1'
                        : '👩 Женщина'}
                  </p>
                  <div className="space-y-2">
                    <div>
                      <label className="block text-[11px] text-[#9DA3C2] mb-1">
                        Имя
                      </label>
                      <input
                        type="text"
                        required
                        disabled={compatLoading}
                        value={womanName}
                        onChange={(e) => setWomanName(e.target.value)}
                        placeholder={
                          customPairType === 'mm'
                            ? 'Например, Артём'
                            : 'Например, Аня'
                        }
                        className="block w-full min-w-0 max-w-full appearance-none rounded-lg bg-[#141833] border border-[#E6C27A]/20 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#9DA3C2] mb-1">
                        Дата рождения
                      </label>
                      <input
                        type="date"
                        required
                        disabled={compatLoading}
                        value={womanBirthDate}
                        onChange={(e) => setWomanBirthDate(e.target.value)}
                        className="block w-full min-w-0 max-w-full appearance-none rounded-lg bg-[#141833] border border-[#E6C27A]/20 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <input
                      type="time"
                      disabled={compatLoading}
                      value={womanBirthTime}
                      onChange={(e) => setWomanBirthTime(e.target.value)}
                      placeholder="Время (опц.)"
                      className="block w-full min-w-0 max-w-full appearance-none rounded-lg bg-[#141833] border border-white/10 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                    />
                    <input
                      type="text"
                      disabled={compatLoading}
                      value={womanBirthCity}
                      onChange={(e) => setWomanBirthCity(e.target.value)}
                      placeholder="Город (опц.)"
                      className="block w-full min-w-0 max-w-full appearance-none rounded-lg bg-[#141833] border border-white/10 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                    />
                  </div>
                </div>

                {/* Второй человек */}
                <div className="rounded-xl bg-[#0B0D1E]/75 border border-white/10 p-3 space-y-2.5">
                  <p className="text-[11px] font-semibold text-[#E6C27A]">
                    {customPairType === 'ww'
                      ? '👩 Женщина 2'
                      : customPairType === 'mm'
                        ? '👨 Мужчина 2'
                        : '👨 Мужчина'}
                  </p>
                  <div className="space-y-2">
                    <div>
                      <label className="block text-[11px] text-[#9DA3C2] mb-1">
                        Имя
                      </label>
                      <input
                        type="text"
                        required
                        disabled={compatLoading}
                        value={manName}
                        onChange={(e) => setManName(e.target.value)}
                        placeholder={
                          customPairType === 'ww'
                            ? 'Например, Маша'
                            : 'Например, Дима'
                        }
                        className="block w-full min-w-0 max-w-full appearance-none rounded-lg bg-[#141833] border border-[#E6C27A]/20 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#9DA3C2] mb-1">
                        Дата рождения
                      </label>
                      <input
                        type="date"
                        required
                        disabled={compatLoading}
                        value={manBirthDate}
                        onChange={(e) => setManBirthDate(e.target.value)}
                        className="block w-full min-w-0 max-w-full appearance-none rounded-lg bg-[#141833] border border-[#E6C27A]/20 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <input
                      type="time"
                      disabled={compatLoading}
                      value={manBirthTime}
                      onChange={(e) => setManBirthTime(e.target.value)}
                      placeholder="Время (опц.)"
                      className="block w-full min-w-0 max-w-full appearance-none rounded-lg bg-[#141833] border border-white/10 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                    />
                    <input
                      type="text"
                      disabled={compatLoading}
                      value={manBirthCity}
                      onChange={(e) => setManBirthCity(e.target.value)}
                      placeholder="Город (опц.)"
                      className="block w-full min-w-0 max-w-full appearance-none rounded-lg bg-[#141833] border border-white/10 px-3 h-[42px] text-xs text-[#F7F5F0] disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={compatLoading}
              className="w-full py-3.5 rounded-2xl lunea-gold-btn text-xs disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {compatLoading ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-[#0B0D1E]/30 border-t-[#0B0D1E] animate-spin" />
                  <span>Считаю совместимость...</span>
                </>
              ) : (
                'Разобрать пару и сохранить ✨'
              )}
            </button>
          </form>

          {compatLoading && (
            <section className="lunea-card rounded-2xl p-5 text-center space-y-3 border border-[#E6C27A]/30">
              <div className="relative w-12 h-12 mx-auto flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-[#E6C27A]/20 border-t-[#E6C27A] animate-spin" />
                <span className="text-lg">💞</span>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-medium text-[#F7F5F0] animate-pulse">
                  {COMPAT_LOADING_STEPS[compatLoadingStep]}
                </p>
                <p className="text-[11px] text-[#9DA3C2]">
                  Глубокий разбор 6 сфер · обычно 10–20 секунд
                </p>
              </div>

              <div className="w-full h-1.5 rounded-full bg-[#0B0D1E] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#E6C27A] to-[#D98A9C] transition-all duration-700"
                  style={{
                    width: `${
                      ((compatLoadingStep + 1) / COMPAT_LOADING_STEPS.length) *
                      90
                    }%`,
                  }}
                />
              </div>
            </section>
          )}

          {activePair && !compatLoading && (
            <section className="space-y-3">
              <div className="lunea-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F7F5F0]">
                      {activePair.partner_name}
                    </h3>
                    <p className="text-[11px] text-[#9DA3C2]">
                      {activePair.analysis?.user_sign} +{' '}
                      {activePair.analysis?.partner_sign}
                    </p>
                  </div>
                  <span className="text-base font-bold text-[#E6C27A] px-3 py-1 rounded-xl bg-[#E6C27A]/10 border border-[#E6C27A]/30">
                    {activePair.score}%
                  </span>
                </div>

                {activePair.analysis?.short_summary && (
                  <p className="text-sm text-[#F7F5F0] leading-relaxed">
                    {activePair.analysis.short_summary}
                  </p>
                )}
              </div>

              {Array.isArray(activePair.analysis?.sections) &&
              activePair.analysis.sections.length > 0 ? (
                <div className="space-y-2">
                  {activePair.analysis.sections.map((sec) => {
                    const isOpen = Boolean(expandedCompatIds[sec.id]);
                    return (
                      <div
                        key={sec.id}
                        className="lunea-card rounded-2xl overflow-hidden border border-white/10"
                      >
                        <button
                          type="button"
                          onClick={() => toggleCompatSection(sec.id)}
                          className="w-full p-4 flex items-center justify-between gap-3 text-left"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="text-lg shrink-0 mt-0.5">
                              {sec.emoji}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#F7F5F0]">
                                {sec.title}
                              </p>
                              <p className="text-[11px] text-[#9DA3C2] mt-0.5">
                                {sec.subtitle}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`text-xs text-[#E6C27A] shrink-0 transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          >
                            ▼
                          </span>
                        </button>

                        {isOpen && (
                          <div className="px-4 pb-4 pt-1 border-t border-white/10">
                            <p className="text-sm text-[#F7F5F0] leading-relaxed whitespace-pre-line">
                              {sec.content}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="lunea-card rounded-2xl p-4 space-y-2.5">
                  <p className="text-sm text-[#F7F5F0] leading-relaxed">
                    <strong>Притяжение:</strong>{' '}
                    {activePair.analysis?.attraction}
                  </p>
                  <p className="text-sm text-[#D98A9C] leading-relaxed">
                    <strong>Триггер в ссорах:</strong>{' '}
                    {activePair.analysis?.conflict_trigger}
                  </p>
                  <p className="text-sm text-[#F5DFB0] leading-relaxed">
                    <strong>Как сближаться:</strong>{' '}
                    {activePair.analysis?.closeness_tip}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  const msg = [
                    `Давай обсудим разбор совместимости: ${activePair.partner_name} (${activePair.score}%).`,
                    activePair.analysis?.user_sign &&
                    activePair.analysis?.partner_sign
                      ? `Знаки: ${activePair.analysis.user_sign} + ${activePair.analysis.partner_sign}.`
                      : '',
                    activePair.analysis?.short_summary
                      ? `Краткий итог: ${activePair.analysis.short_summary}`
                      : '',
                    'Помоги мне глубже разобраться в этой паре и что здесь самое важное.',
                  ]
                    .filter(Boolean)
                    .join('\n');
                  onDiscussInChat(msg);
                }}
                className="w-full py-3 rounded-xl bg-[#D98A9C]/20 border border-[#D98A9C]/40 text-xs font-medium text-[#F7F5F0]"
              >
                💬 Обсудить эту совместимость в чате с LUNÉA
              </button>
            </section>
          )}

          {activeSavedList.length > 0 && (
            <section className="lunea-card rounded-2xl p-4 space-y-2">
              <p className="text-xs font-medium text-[#9DA3C2]">
                {compatMode === 'self'
                  ? 'Сохранённые пары'
                  : 'Сохранённые другие пары'}
              </p>
              <div className="space-y-2">
                {activeSavedList.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (compatMode === 'self') {
                        setCurrentSelfPair(p);
                      } else {
                        setCurrentOtherPair(p);
                      }
                      setExpandedCompatIds({});
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#0B0D1E]/70 border border-white/10 text-left hover:border-[#E6C27A]/40"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#F7F5F0]">
                        {p.partner_name}
                      </p>
                      <p className="text-[10px] text-[#9DA3C2]">
                        {compatMode === 'other' &&
                        p.analysis?.person1_birth_date
                          ? `${p.analysis.person1_birth_date} · ${p.partner_birth_date}`
                          : p.partner_birth_date}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#E6C27A]">
                      {p.score}%
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}