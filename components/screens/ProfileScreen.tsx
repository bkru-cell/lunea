'use client';

import React, { useState } from 'react';
import AppGuideModal from '@/components/AppGuideModal';
import PlanInfoModal from '@/components/PlanInfoModal';
import SupportModal from '@/components/SupportModal';
import { UserMemory, UserProfile } from '@/types/lunea';
import PersonDataFields from '@/components/PersonDataFields';

interface ProfileScreenProps {
  user: UserProfile;
  memory: UserMemory | null;
  onUserUpdate: (u: UserProfile) => void;
  onMemoryUpdate: (m: UserMemory) => void;
  onOpenPricing: () => void;
  onOpenAdmin?: () => void;
}

export default function ProfileScreen({
  user,
  memory,
  onUserUpdate,
  onMemoryUpdate,
  onOpenPricing,
  onOpenAdmin,
}: ProfileScreenProps) {
  const [planInfoOpen, setPlanInfoOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [referralsCount, setReferralsCount] = useState<number>(0);

  React.useEffect(() => {
    fetch('/api/referrals?userId=' + encodeURIComponent(user.id))
      .then((r) => r.json())
      .then((d) => { if (typeof d?.count === 'number') setReferralsCount(d.count); })
      .catch(() => {});
  }, [user.id]);
  const [copiedRef, setCopiedRef] = useState(false);
  const [homeHint, setHomeHint] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Редактирование данных профиля
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(
    user.display_name || user.first_name || ''
  );
  const [editBirthDate, setEditBirthDate] = useState(
    user.birth_date || '1999-05-15'
  );
  const [editBirthTime, setEditBirthTime] = useState(user.birth_time || '');
  const [editBirthCity, setEditBirthCity] = useState(user.birth_city || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savedOk, setSavedOk] = useState(false);

  const safeMemory: UserMemory | null = memory ?? null;
  const rawFacts: unknown[] = Array.isArray(safeMemory?.facts)
    ? (safeMemory?.facts as unknown[])
    : [];

  const facts: string[] = rawFacts
    .map((item: unknown): string => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const candidate =
          obj.fact ?? obj.text ?? obj.content ?? obj.value ?? obj.title;
        if (typeof candidate === 'string') return candidate;
      }
      return '';
    })
    .filter((s: string): boolean => s.trim().length > 0);

  const rawTarot: unknown[] = Array.isArray(safeMemory?.recent_tarot)
    ? (safeMemory?.recent_tarot as unknown[])
    : [];

  const recentTarot: Array<{ card_name: string }> = rawTarot
    .filter(
      (item: unknown): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object')
    )
    .map((item) => ({
      card_name: typeof item.card_name === 'string' ? item.card_name : 'Карта',
    }));

  const refCode = user.referral_code || 'LUNPREVIEW';
  const refLink = `https://t.me/BatLuneabot?startapp=${refCode}`;
  const displayName = user.display_name || user.first_name || 'Алина';
  const initial = displayName.trim().charAt(0).toUpperCase() || 'L';
  const totalReadings =
    user.free_deep_readings_left + user.paid_deep_readings_left;

  const handleOpenEdit = () => {
    setEditName(user.display_name || user.first_name || '');
    setEditBirthDate(user.birth_date || '1999-05-15');
    setEditBirthTime(user.birth_time || '');
    setEditBirthCity(user.birth_city || '');
    setSaveError('');
    setSavedOk(false);
    setEditing(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || !editBirthDate.trim() || !editBirthCity.trim()) {
      setSaveError('Заполни имя, дату рождения и город');
      return;
    }

    setSavingProfile(true);
    setSaveError('');
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          displayName: editName.trim(),
          birthDate: editBirthDate,
          birthTime: editBirthTime,
          birthCity: editBirthCity.trim(),
          mainFocus: user.main_focus || 'relationships',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось сохранить данные');
      }
      if (data.user) onUserUpdate(data.user);
      if (data.memory) onMemoryUpdate(data.memory);
      setEditing(false);
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2500);
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddToHomeScreen = () => {
    const tg = (
      window as unknown as {
        Telegram?: { WebApp?: { addToHomeScreen?: () => void } };
      }
    ).Telegram?.WebApp;
    if (tg && typeof tg.addToHomeScreen === 'function') {
      tg.addToHomeScreen();
    } else {
      setHomeHint((v) => !v);
    }
  };

  const handleCopyRef = async () => {
    await navigator.clipboard?.writeText(refLink).catch(() => {});
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleShareTelegram = () => {
    const shareText = encodeURIComponent(
      'Лови приглашение в LUNÉA 🌙 Разборы переписок, Таро, натальная карта и Подружка 24/7 — по моей ссылке нам обеим дадут +2 бесплатных разбора ✨'
    );
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${shareText}`;
    const tg = (window as unknown as { Telegram?: { WebApp?: { openTelegramLink?: (u: string) => void } } }).Telegram?.WebApp;
    if (tg?.openTelegramLink) {
      tg.openTelegramLink(shareUrl);
    } else {
      window.open(shareUrl, '_blank');
    }
  };

  const handleDeleteFact = async (idx: number) => {
    setBusy(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          user,
          memory: safeMemory,
          action: 'delete_fact',
          factIndex: idx,
        }),
      });
      const data = await res.json();
      if (data?.memory) onMemoryUpdate(data.memory);
    } finally {
      setBusy(false);
    }
  };

  const handleClearMemory = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          user,
          memory: safeMemory,
          action: 'clear_memory',
        }),
      });
      const data = await res.json();
      if (data?.memory) onMemoryUpdate(data.memory);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleNotif = async (type: 'morning' | 'evening') => {
    const nextMorning =
      type === 'morning'
        ? !(user.push_morning_enabled ?? true)
        : user.push_morning_enabled ?? true;
    const nextEvening =
      type === 'evening'
        ? !(user.push_evening_enabled ?? true)
        : user.push_evening_enabled ?? true;

    setBusy(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          user,
          action: 'toggle_notifications',
          pushMorningEnabled: nextMorning,
          pushEveningEnabled: nextEvening,
        }),
      });
      const data = await res.json();
      if (data?.user) onUserUpdate(data.user);
    } finally {
      setBusy(false);
    }
  };

  const morningOn = user.push_morning_enabled ?? true;
  const eveningOn = user.push_evening_enabled ?? true;

  return (
    <div className="space-y-4">
      {/* Шапка профиля + редактирование */}
      <section className="lunea-card rounded-3xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#E6C27A]/35 via-[#D98A9C]/25 to-[#141833] border border-[#E6C27A]/60 flex items-center justify-center text-xl font-semibold text-[#F7F5F0] shrink-0 shadow-lg shadow-[#E6C27A]/10">
              {initial}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-[#F7F5F0] truncate">
                {displayName}
              </h2>
              <p className="text-xs text-[#E6C27A] mt-0.5">
                {safeMemory?.astro_summary?.sun || 'Астро-профиль'}
              </p>
            </div>
          </div>

          {!editing && (
            <button
              type="button"
              onClick={handleOpenEdit}
              className="px-3 py-1.5 rounded-full bg-white/5 border border-[#E6C27A]/30 text-[11px] font-medium text-[#E6C27A] hover:border-[#E6C27A] shrink-0"
            >
              Изменить ✏️
            </button>
          )}
        </div>

        {/* Текущие данные рождения */}
        {!editing && (
          <div className="flex flex-wrap gap-2">
            {user.birth_date && (
              <span className="text-[11px] px-3 py-1 rounded-full bg-[#0B0D1E]/85 border border-white/10 text-[#9DA3C2]">
                📅 {user.birth_date}
              </span>
            )}
            {user.birth_time && (
              <span className="text-[11px] px-3 py-1 rounded-full bg-[#0B0D1E]/85 border border-white/10 text-[#9DA3C2]">
                🕒 {user.birth_time}
              </span>
            )}
            {user.birth_city && (
              <span className="text-[11px] px-3 py-1 rounded-full bg-[#0B0D1E]/85 border border-white/10 text-[#9DA3C2]">
                📍 {user.birth_city}
              </span>
            )}
          </div>
        )}

        {savedOk && (
          <div className="rounded-xl bg-[#E6C27A]/15 border border-[#E6C27A]/40 px-3 py-2 text-xs text-[#E6C27A] text-center">
            Данные профиля обновлены ✓
          </div>
        )}

        {/* Форма редактирования данных */}
        {editing && (
          <form
            onSubmit={handleSaveProfile}
            className="pt-2 border-t border-white/10 space-y-3.5"
          >
            <PersonDataFields
              name={editName}
              onNameChange={setEditName}
              nameLabel="Как тебя называть?"
              namePlaceholder="Например, Алина"
              birthDate={editBirthDate}
              onBirthDateChange={setEditBirthDate}
              birthTime={editBirthTime}
              onBirthTimeChange={setEditBirthTime}
              birthCity={editBirthCity}
              onBirthCityChange={setEditBirthCity}
              requiredName
              requiredDate
              requiredCity
              disabled={savingProfile}
              compact
            />

            {saveError && (
              <p className="text-xs text-[#D98A9C] pl-2">{saveError}</p>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => setEditing(false)}
                className="px-4 py-2.5 rounded-full border border-white/15 text-xs text-[#9DA3C2]"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="flex-1 py-2.5 rounded-full lunea-gold-btn text-xs disabled:opacity-50"
              >
                {savingProfile ? 'Сохраняю...' : 'Сохранить изменения ✨'}
              </button>
            </div>
          </form>
        )}

        {/* Тариф и баланс разборов */}
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => setPlanInfoOpen(true)}
            className="text-left rounded-2xl bg-[#0B0D1E]/80 border border-[#E6C27A]/25 hover:border-[#E6C27A]/60 transition-colors p-3 active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-1">
              <p className="text-[10px] uppercase tracking-wider text-[#9DA3C2]">
                Твой тариф
              </p>
              <span className="text-[10px] text-[#E6C27A]/80">инфо ›</span>
            </div>
            <p className="text-sm font-semibold text-[#E6C27A] mt-0.5">
              {({ free: '🌅 Рассвет', sos: '✨ Искра', week: '🌌 Сумерки', month: '🌕 Полнолуние', year: '🌑 Затмение' } as Record<string, string>)[user.plan_code] || '🌅 Рассвет'}
            </p>
          </button>
          <div className="rounded-2xl bg-[#0B0D1E]/80 border border-white/10 p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#9DA3C2]">
              Глубоких разборов
            </p>
            <p className="text-sm font-semibold text-[#F7F5F0] mt-0.5">
              {['week', 'month', 'year'].includes(user.plan_code) &&
              Boolean(user.subscription_expires_at) &&
              new Date(user.subscription_expires_at!).getTime() > Date.now() ? (
                <>
                  ∞ Безлимит
                  {totalReadings > 0 && (
                    <span className="block text-[10px] font-normal text-[#9DA3C2]">
                      в запасе: {totalReadings}
                    </span>
                  )}
                </>
              ) : (
                totalReadings
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenPricing}
          className="w-full py-3 rounded-full lunea-gold-btn text-xs"
        >
          Тарифы и пакеты ✨
        </button>
      </section>

      {/* Уведомления с аккуратными тумблерами */}
      <section className="lunea-card rounded-3xl p-4 space-y-3.5">
        <h3 className="text-sm font-semibold text-[#F7F5F0]">Уведомления</h3>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#F7F5F0]">
              Утренний ритм и Карта дня
            </p>
            <p className="text-[11px] text-[#9DA3C2]">
              Мягкий настрой и подсказка утром
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleToggleNotif('morning')}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
              morningOn ? 'bg-[#E6C27A]' : 'bg-[#0B0D1E] border border-white/20'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform ${
                morningOn
                  ? 'translate-x-5 bg-[#0B0D1E]'
                  : 'translate-x-0 bg-[#9DA3C2]'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div>
            <p className="text-xs font-medium text-[#F7F5F0]">
              Вечерняя бережная сверка
            </p>
            <p className="text-[11px] text-[#9DA3C2]">
              Тёплый вопрос в конце дня
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleToggleNotif('evening')}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
              eveningOn ? 'bg-[#E6C27A]' : 'bg-[#0B0D1E] border border-white/20'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform ${
                eveningOn
                  ? 'translate-x-5 bg-[#0B0D1E]'
                  : 'translate-x-0 bg-[#9DA3C2]'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Два квадрата: На экран домой + Рефералка */}
        <section className="grid grid-cols-2 gap-3">
          {/* Левый квадрат: На экран домой */}
          <div className="lunea-card rounded-3xl p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="w-9 h-9 rounded-2xl bg-[#E6C27A]/15 border border-[#E6C27A]/30 flex items-center justify-center text-lg">
                📲
              </div>
              <h3 className="text-xs font-semibold text-[#F7F5F0] leading-snug">
                На экран домой
              </h3>
              <p className="text-[11px] text-[#9DA3C2] leading-snug">
                Вынеси иконку LUNÉA на экран телефона для быстрого входа.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddToHomeScreen}
              className="w-full py-2.5 rounded-2xl bg-[#E6C27A]/15 border border-[#E6C27A]/40 text-[11px] font-medium text-[#E6C27A]"
            >
              Добавить иконку
            </button>
          </div>

          {/* Правый квадрат: Рефералка */}
          <div className="lunea-card rounded-3xl p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <div className="w-9 h-9 rounded-2xl bg-[#E6C27A]/15 border border-[#E6C27A]/30 flex items-center justify-center text-lg">
                  🎁
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E6C27A]/15 border border-[#E6C27A]/30 text-[#E6C27A]">
                  {referralsCount} др.
                </span>
              </div>
              <h3 className="text-xs font-semibold text-[#F7F5F0] leading-snug">
                Пригласи подругу
              </h3>
              <p className="text-[11px] text-[#9DA3C2] leading-snug">
                Когда новая подруга зайдёт по твоей ссылке, вам обеим начислят +2 разбора, а бот пришлёт уведомление.
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleShareTelegram}
                className="flex-1 py-2.5 rounded-2xl bg-[#E6C27A] text-[#0B0D1E] text-[11px] font-semibold"
              >
                Отправить
              </button>
              <button
                type="button"
                onClick={handleCopyRef}
                title="Скопировать ссылку"
                className="px-2.5 py-2.5 rounded-2xl bg-[#0B0D1E] border border-white/15 text-[11px] text-[#F7F5F0]"
              >
                {copiedRef ? '✓' : '📋'}
              </button>
            </div>
          </div>
        </section>

        {homeHint && (
          <div className="lunea-card rounded-2xl p-3 border border-[#E6C27A]/30 text-[11px] text-[#D6DAE8] leading-relaxed">
            Нажми на кнопку <strong>«⋯»</strong> в правом верхнем углу окна Telegram и выбери{' '}
            <strong>«Добавить на экран Домой»</strong>.
          </div>
        )}

        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="w-full lunea-card rounded-2xl px-4 py-3 flex items-center justify-between text-xs text-[#D6DAE8] border border-white/10"
        >
          <span>✨ Как пользоваться LUNÉA (краткий гид)</span>
          <span className="text-[#E6C27A]">Открыть →</span>
        </button>

        <AppGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      {/* Управление памятью */}
      <section className="lunea-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#F7F5F0]">Память LUNÉA</h3>
          {facts.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleClearMemory}
              className="text-[11px] text-[#D98A9C] underline"
            >
              Очистить память
            </button>
          )}
        </div>

        {facts.length === 0 ? (
          <p className="text-xs text-[#9DA3C2] leading-relaxed">
            Пока заметок нет — LUNÉA бережно запоминает важные детали по мере
            общения в чате и раскладов.
          </p>
        ) : (
          <div className="space-y-2">
            {facts.map((fact, idx) => (
              <div
                key={`${idx}-${fact.slice(0, 12)}`}
                className="flex items-center justify-between gap-2 rounded-2xl bg-[#0B0D1E]/80 border border-white/10 px-3.5 py-2.5 text-xs"
              >
                <span className="text-[#F7F5F0] leading-snug">{fact}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDeleteFact(idx)}
                  className="text-[11px] text-[#9DA3C2] hover:text-[#D98A9C] shrink-0"
                >
                  Удалить
                </button>
              </div>
            ))}
          </div>
        )}

        {recentTarot.length > 0 && (
          <div className="pt-2.5 border-t border-white/10">
            <p className="text-[11px] text-[#9DA3C2] mb-2">Недавние карты:</p>
            <div className="flex flex-wrap gap-1.5">
              {recentTarot.slice(0, 6).map((t, i) => (
                <span
                  key={`${t.card_name}-${i}`}
                  className="text-[11px] px-3 py-1 rounded-full bg-[#E6C27A]/10 text-[#E6C27A] border border-[#E6C27A]/25"
                >
                  {t.card_name}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={() => setSupportOpen(true)}
        className="w-full py-3 rounded-full border border-[#E6C27A]/35 bg-[#E6C27A]/10 hover:bg-[#E6C27A]/15 text-xs font-medium text-[#E6C27A] transition"
      >
        💬 Написать в техподдержку
      </button>

      {user.is_admin && onOpenAdmin && (
        <button
          type="button"
          onClick={onOpenAdmin}
          className="w-full py-3 rounded-full border border-[#D98A9C]/40 bg-[#D98A9C]/10 text-xs font-medium text-[#D98A9C]"
        >
          Открыть CRM и рассылки админа →
        </button>
      )}
    
      <PlanInfoModal
        open={planInfoOpen}
        onClose={() => setPlanInfoOpen(false)}
        user={user}
        totalReadings={totalReadings}
        onOpenPricing={onOpenPricing}
      />

      <SupportModal
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        user={user}
      />
    </div>
  );
}