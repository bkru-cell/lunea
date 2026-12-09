'use client';

import React, { useEffect, useState } from 'react';

type ClientRow = {
  id: string;
  telegram_id: number;
  username: string | null;
  first_name: string | null;
  display_name: string | null;
  plan_code: 'free' | 'sos' | 'week' | 'month' | 'year';
  subscription_expires_at: string | null;
  free_deep_readings_left: number;
  companion_messages_used: number;
  crm_notes: string | null;
  last_active_at: string;
  tg_handle: string | null;
  tg_link: string;
};

export function CrmPanel({ adminTelegramId }: { adminTelegramId?: number }) {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'paid' | 'free'>('all');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadClients() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ search, filter });
      const res = await fetch(`/api/admin/users?${params.toString()}`, {
        headers: adminTelegramId ? { 'x-telegram-id': String(adminTelegramId) } : {},
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load clients');
      setClients(json.clients || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClients();
  }, [filter]);

  async function changeSubscription(
    userId: string,
    action: 'grant' | 'revoke',
    planCode: 'week' | 'month' | 'year' = 'month',
    days = 30
  ) {
    setBusyId(userId);
    setError(null);
    try {
      const res = await fetch('/api/admin/subscription', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminTelegramId ? { 'x-telegram-id': String(adminTelegramId) } : {}),
        },
        body: JSON.stringify({
          user_id: userId,
          action,
          plan_code: planCode,
          days,
          reason: action === 'grant' ? `CRM +${days}d (${planCode})` : 'CRM revoke',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update subscription');
      await loadClients();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4 p-4 text-white">
      <div className="flex flex-wrap gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && loadClients()}
          placeholder="Поиск по @username, ID или имени..."
          className="flex-1 min-w-[200px] rounded-xl bg-white/10 px-3 py-2 text-sm outline-none"
        />
        <button
          onClick={loadClients}
          className="rounded-xl bg-amber-400/20 px-4 py-2 text-sm font-medium text-amber-200"
        >
          Найти
        </button>
      </div>

      <div className="flex gap-2 text-xs">
        {(['all', 'paid', 'free'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`rounded-lg px-3 py-1.5 ${
              filter === tab ? 'bg-amber-400 text-black font-semibold' : 'bg-white/10 text-white/80'
            }`}
          >
            {tab === 'all' ? 'Все' : tab === 'paid' ? 'Подписки' : 'Free'}
          </button>
        ))}
      </div>

      {error && <div className="rounded-xl bg-red-500/20 p-3 text-xs text-red-200">{error}</div>}
      {loading && <div className="text-xs text-white/60">Загрузка клиентов...</div>}

      <div className="space-y-2.5">
        {clients.map((c) => (
          <div
            key={c.id}
            className="rounded-2xl border border-white/10 bg-white/5 p-3.5 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium text-sm">
                  {c.display_name || c.first_name || 'Без имени'}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/70 mt-0.5">
                  <a
                    href={c.tg_link}
                    target="_blank"
                    rel="noreferrer"
                    className="text-amber-300 underline"
                  >
                    {c.tg_handle ? `${c.tg_handle} (ЛС)` : `ID ${c.telegram_id} (ЛС)`}
                  </a>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(String(c.telegram_id))}
                    className="rounded bg-white/10 px-1.5 py-0.5 text-[11px]"
                  >
                    ID: {c.telegram_id}
                  </button>
                </div>
              </div>

              <div className="text-right text-xs">
                <span className="rounded-full bg-white/10 px-2.5 py-1 font-medium uppercase">
                  {c.plan_code}
                </span>
                {c.subscription_expires_at && (
                  <div className="text-[11px] text-white/60 mt-1">
                    до {new Date(c.subscription_expires_at).toLocaleDateString('ru-RU')}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                disabled={busyId === c.id}
                onClick={() => changeSubscription(c.id, 'grant', 'week', 7)}
                className="rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs text-emerald-200 disabled:opacity-50"
              >
                +7 дн
              </button>
              <button
                disabled={busyId === c.id}
                onClick={() => changeSubscription(c.id, 'grant', 'month', 30)}
                className="rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs text-emerald-200 disabled:opacity-50"
              >
                +30 дн
              </button>
              <button
                disabled={busyId === c.id}
                onClick={() => changeSubscription(c.id, 'grant', 'year', 365)}
                className="rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs text-emerald-200 disabled:opacity-50"
              >
                +1 год
              </button>
              {c.plan_code !== 'free' && (
                <button
                  disabled={busyId === c.id}
                  onClick={() => changeSubscription(c.id, 'revoke')}
                  className="rounded-lg bg-rose-500/20 px-2.5 py-1.5 text-xs text-rose-200 disabled:opacity-50"
                >
                  Забрать
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}