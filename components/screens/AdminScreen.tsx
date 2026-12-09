'use client';

import React, { useEffect, useState } from 'react';

interface AdminUserRow {
  id: string;
  telegram_id: number;
  username?: string | null;
  display_name?: string | null;
  first_name?: string | null;
  plan_code?: string | null;
  free_deep_readings_left?: number | null;
  paid_deep_readings_left?: number | null;
  crm_notes?: string | null;
}

interface AdminScreenProps {
  onBack: () => void;
}

function getAdminTelegramId(): number {
  if (typeof window !== 'undefined') {
    const tgId = (window as unknown as {
      Telegram?: { WebApp?: { initDataUnsafe?: { user?: { id?: number } } } };
    })?.Telegram?.WebApp?.initDataUnsafe?.user?.id;
    if (tgId) return Number(tgId);
  }
  return 685230653;
}

export default function AdminScreen({ onBack }: AdminScreenProps) {
  const [stats, setStats] = useState({
    totalUsers: 0,
    paidUsers: 0,
    totalRevenue: 0,
  });
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [broadcastText, setBroadcastText] = useState('');
  const [segment, setSegment] = useState<'all' | 'free' | 'paid'>('all');
  const [statusMsg, setStatusMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const adminId = getAdminTelegramId();
      let data: any = null;

      const resMain = await fetch(`/api/admin?adminTelegramId=${adminId}`, {
        cache: 'no-store',
      });
      if (resMain.ok) {
        data = await resMain.json();
      }

      let list: AdminUserRow[] = Array.isArray(data?.users)
        ? data.users
        : Array.isArray(data?.clients)
          ? data.clients
          : [];

      if (list.length === 0) {
        const resUsers = await fetch('/api/admin/users', { cache: 'no-store' });
        if (resUsers.ok) {
          const usersData = await resUsers.json();
          if (Array.isArray(usersData?.users)) {
            list = usersData.users;
          } else if (Array.isArray(usersData?.clients)) {
            list = usersData.clients;
          }
          if (usersData?.stats) {
            data = { ...data, stats: usersData.stats };
          }
        }
      }

      setUsers(list);

      if (data?.stats) {
        setStats(data.stats);
      } else {
        const paidCount = list.filter(
          (u) => u.plan_code && u.plan_code !== 'free'
        ).length;
        setStats({
          totalUsers: list.length,
          paidUsers: paidCount,
          totalRevenue: 0,
        });
      }
    } catch {
      setStatusMsg('Не удалось загрузить список пользователей');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleGrantCredit = async (targetUserId: string) => {
    setStatusMsg('');
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminTelegramId: getAdminTelegramId(),
          action: 'update_user',
          targetUserId,
          addCredits: 1,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg('Начислен +1 глубокий разбор');
        loadData();
      } else {
        setStatusMsg(data?.error || 'Ошибка начисления разбора');
      }
    } catch {
      setStatusMsg('Ошибка сети при начислении');
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastText.trim()) return;
    setSending(true);
    setStatusMsg('');
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminTelegramId: getAdminTelegramId(),
          action: 'send_broadcast',
          segment,
          text: broadcastText,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg(
          `Рассылка отправлена (получателей: ${data.sentCount || 0})`
        );
        setBroadcastText('');
      } else {
        setStatusMsg(data?.error || 'Ошибка отправки рассылки');
      }
    } catch {
      setStatusMsg('Ошибка сети при отправке рассылки');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-[#F7F5F0]">
          CRM и Рассылки
        </h2>
        <button
          type="button"
          onClick={onBack}
          className="text-xs px-3 py-1.5 rounded-xl bg-white/10 text-[#9DA3C2]"
        >
          ← В профиль
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl p-2.5 text-xs text-[#E6C27A] bg-[#E6C27A]/15 border border-[#E6C27A]/30">
          {statusMsg}
        </div>
      )}

      {/* Метрики */}
      <div className="grid grid-cols-3 gap-2">
        <div className="lunea-card rounded-2xl p-3 text-center">
          <p className="text-lg font-bold text-[#F7F5F0]">{stats.totalUsers}</p>
          <p className="text-[10px] text-[#9DA3C2]">Всего юзеров</p>
        </div>
        <div className="lunea-card rounded-2xl p-3 text-center">
          <p className="text-lg font-bold text-[#E6C27A]">{stats.paidUsers}</p>
          <p className="text-[10px] text-[#9DA3C2]">Платящих</p>
        </div>
        <div className="lunea-card rounded-2xl p-3 text-center">
          <p className="text-lg font-bold text-[#D98A9C]">
            {stats.totalRevenue} ₽
          </p>
          <p className="text-[10px] text-[#9DA3C2]">Выручка</p>
        </div>
      </div>

      {/* Рассылка по сегментам */}
      <form
        onSubmit={handleSendBroadcast}
        className="lunea-card rounded-2xl p-4 space-y-3"
      >
        <h3 className="text-sm font-semibold text-[#F7F5F0]">
          Рассылка в Telegram
        </h3>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'all', label: 'Всем' },
              { id: 'free', label: 'Бесплатным' },
              { id: 'paid', label: 'С подпиской' },
            ] as const
          ).map((seg) => (
            <button
              key={seg.id}
              type="button"
              onClick={() => setSegment(seg.id)}
              className={`py-1.5 rounded-xl text-xs border ${
                segment === seg.id
                  ? 'bg-[#E6C27A]/20 border-[#E6C27A] text-[#E6C27A]'
                  : 'bg-[#0B0D1E] border-white/10 text-[#9DA3C2]'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          value={broadcastText}
          onChange={(e) => setBroadcastText(e.target.value)}
          placeholder="Текст сообщения от бота LUNÉA..."
          className="w-full rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/20 p-3 text-xs text-[#F7F5F0]"
        />

        <button
          type="submit"
          disabled={sending || !broadcastText.trim()}
          className="w-full py-2.5 rounded-xl lunea-gold-btn text-xs disabled:opacity-50"
        >
          {sending ? 'Отправляю...' : 'Отправить рассылку ✨'}
        </button>
      </form>

      {/* Карточки пользователей */}
      <section className="lunea-card rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#F7F5F0]">
            Пользователи ({users.length})
          </h3>
          <button
            type="button"
            onClick={loadData}
            className="text-[11px] px-2.5 py-1 rounded-lg bg-white/10 text-[#9DA3C2]"
          >
            Обновить
          </button>
        </div>

        {loading ? (
          <p className="text-xs text-[#9DA3C2]">Загружаю список...</p>
        ) : users.length === 0 ? (
          <p className="text-xs text-[#9DA3C2]">Пользователей пока нет.</p>
        ) : (
          <div className="space-y-2">
            {users.map((u) => {
              const plan = (u.plan_code || 'free').toUpperCase();
              const readings =
                (u.free_deep_readings_left || 0) +
                (u.paid_deep_readings_left || 0);
              return (
                <div
                  key={u.id}
                  className="rounded-xl bg-[#0B0D1E]/80 border border-white/10 p-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-medium text-[#F7F5F0]">
                      {u.display_name || u.first_name || 'Без имени'}{' '}
                      {u.username ? (
                        <span className="text-[#9DA3C2]">@{u.username}</span>
                      ) : null}
                    </p>
                    <p className="text-[10px] text-[#9DA3C2]">
                      Тариф: {plan} · Разборов: {readings}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleGrantCredit(u.id)}
                    className="text-[11px] px-2.5 py-1.5 rounded-lg bg-[#E6C27A]/15 border border-[#E6C27A]/40 text-[#E6C27A]"
                  >
                    +1 разбор
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}