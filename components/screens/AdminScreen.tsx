'use client';

import React, { useEffect, useMemo, useState } from 'react';

interface AdminUserRow {
  id: string;
  telegram_id: number;
  username?: string | null;
  display_name?: string | null;
  first_name?: string | null;
  birth_date?: string | null;
  paywall_opened_at?: string | null;
  birth_city?: string | null;
  plan_code?: string | null;
  subscription_expires_at?: string | null;
  free_deep_readings_left?: number | null;
  paid_deep_readings_left?: number | null;
  companion_messages_used?: number | null;
  referred_by?: string | null;
  crm_notes?: string | null;
  created_at?: string | null;
  last_active_at?: string | null;
  is_admin?: boolean | null;
}

interface AdminOrderRow {
  id: string;
  user_id: string;
  plan_code?: string | null;
  amount_rub?: number | null;
  currency?: string | null;
  status?: string | null;
  provider?: string | null;
  metadata?: {
    title?: string;
    amount_byn?: number;
    amount_rub?: number;
    stars?: number;
  } | null;
  created_at?: string | null;
}

interface AdminScreenProps {
  onBack: () => void;
}

type CrmTab = 'clients' | 'flow' | 'revenue' | 'subs' | 'broadcast';
type PeriodMode = 'today' | 'months' | 'custom' | 'all';
type PlanFilter = 'all' | 'free' | 'sos' | 'week' | 'month' | 'year';
type RevenueSource = 'all' | 'fiat' | 'stars';

const PLAN_LABELS: Record<string, string> = {
  free: '🌅 Рассвет',
  sos: '✨ Искра',
  week: '🌌 Сумерки',
  month: '🌕 Полнолуние',
  year: '🌑 Затмение',
};

const PROVIDER_LABELS: Record<string, string> = {
  telegram_stars: '⭐ Telegram Stars',
  test_instant: '🧪 Тест / Быстрая',
  card: '💳 Карта',
  manual: '🛠 Ручная выдача',
};

function getAdminTelegramId(): number {
  if (typeof window !== 'undefined') {
    const tgId = (
      window as unknown as {
        Telegram?: { WebApp?: { initDataUnsafe?: { user?: { id?: number } } } };
      }
    )?.Telegram?.WebApp?.initDataUnsafe?.user?.id;
    if (tgId) return Number(tgId);
  }
  return 685230653;
}

function getOrderMeta(o: AdminOrderRow): Record<string, unknown> {
  const raw = o as unknown as { meta?: Record<string, unknown>; metadata?: Record<string, unknown> };
  return raw.meta || raw.metadata || {};
}

const STAR_PAYOUT_USD = 0.013; // курс вывода Telegram Stars через Fragment
const USD_TO_BYN = 3.25;
const USD_TO_RUB = 95;

function getOrderByn(o: AdminOrderRow): number {
  if (isStarsOrder(o)) {
    const stars = getOrderStars(o);
    if (stars > 0) {
      return Number((stars * STAR_PAYOUT_USD * USD_TO_BYN).toFixed(2));
    }
  }
  const meta = getOrderMeta(o);
  if (typeof meta.amount_byn === 'number') return meta.amount_byn;
  const rub = Number(o.amount_rub || meta.amount_rub || 0);
  return Number((rub / 28).toFixed(2));
}

function getOrderRub(o: AdminOrderRow): number {
  if (isStarsOrder(o)) {
    const stars = getOrderStars(o);
    if (stars > 0) {
      return Math.round(stars * STAR_PAYOUT_USD * USD_TO_RUB);
    }
  }
  const meta = getOrderMeta(o);
  return Number(o.amount_rub || meta.amount_rub || 0);
}

function isStarsOrder(o: AdminOrderRow): boolean {
  const raw = o as unknown as { payment_method?: string; amount_stars?: number };
  return (
    ['stars', 'telegram_stars'].includes(String(raw.payment_method || o.provider || '').toLowerCase()) ||
    String(o.currency || '').toUpperCase() === 'XTR' ||
    Number(raw.amount_stars || 0) > 0
  );
}

function getOrderStars(o: AdminOrderRow): number {
  const raw = o as unknown as { amount_stars?: number };
  const meta = getOrderMeta(o);
  return Number(raw.amount_stars || meta.stars || 0);
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getMonthKey(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthTitle(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
}

function formatMonthRange(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const startY = String(y).slice(-2);
  const startM = String(m || 1).padStart(2, '0');
  const nextMNum = m === 12 ? 1 : (m || 1) + 1;
  const nextYNum = m === 12 ? y + 1 : y;
  const endY = String(nextYNum).slice(-2);
  const endM = String(nextMNum).padStart(2, '0');
  return `01.${startM}.${startY} — 01.${endM}.${endY}`;
}

function toInputDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

class AdminErrorBoundary extends React.Component<
  { children: React.ReactNode; onBack: () => void },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode; onBack: () => void }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="p-4 space-y-3 text-xs text-rose-200">
          <button
            type="button"
            onClick={this.props.onBack}
            className="px-3 py-1.5 rounded-xl bg-white/10 text-white"
          >
            ← Назад
          </button>
          <p className="font-semibold text-sm text-rose-300">Ошибка в CRM:</p>
          <pre className="p-3 rounded-xl bg-black/50 whitespace-pre-wrap break-all text-[11px]">
            {this.state.error.message}
            {'\n\n'}
            {this.state.error.stack?.slice(0, 800)}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AdminScreen(props: AdminScreenProps) {
  return (
    <AdminErrorBoundary onBack={props.onBack}>
      <AdminScreenInner {...props} />
    </AdminErrorBoundary>
  );
}

function AdminScreenInner({ onBack }: AdminScreenProps) {
  const [tab, setTab] = useState<CrmTab>('clients');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Фильтры вкладки "Клиенты"
  const [planFilter, setPlanFilter] = useState<PlanFilter>('all');
  const [quickFilter, setQuickFilter] = useState<'none' | 'expiring' | 'activeToday'>('none');
  const [searchQuery, setSearchQuery] = useState('');

  // Единый фильтр периодов для аналитических вкладок
  const [period, setPeriod] = useState<PeriodMode>('today');
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return toInputDate(d);
  });
  const [customTo, setCustomTo] = useState(() => toInputDate(new Date()));

  // Внутренний профиль клиента
  const [selectedUser, setSelectedUser] = useState<AdminUserRow | null>(null);
  const [editPlan, setEditPlan] = useState('free');
  const [editDays, setEditDays] = useState(30);
  const [editFree, setEditFree] = useState(0);
  const [editPaid, setEditPaid] = useState(0);
  const [editNotes, setEditNotes] = useState('');
  const [recordPayment, setRecordPayment] = useState(false);
  const [paymentAmountByn, setPaymentAmountByn] = useState('14.99');
  const [savingClient, setSavingClient] = useState(false);
  const [clientSaveMsg, setClientSaveMsg] = useState('');

  // Рассылка
  const [broadcastText, setBroadcastText] = useState('');
  const [segment, setSegment] = useState<'all' | 'free' | 'paid' | 'expiring'>('all');
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const loadCrm = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const adminId = getAdminTelegramId();
      const res = await fetch(`/api/admin/crm?adminTelegramId=${adminId}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Ошибка загрузки CRM');
      setUsers(Array.isArray(data.users) ? data.users : []);
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCrm();
  }, []);

  const [revenueSource, setRevenueSource] = useState<RevenueSource>('all');

  const paidOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          (!o.status || o.status === 'paid' || o.status === 'completed') &&
          (getOrderByn(o) > 0 || getOrderStars(o) > 0)
      ),
    [orders]
  );

  // Проверка попадания даты в выбранный период
  const isInPeriod = (iso?: string | null): boolean => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return false;
    if (period === 'all' || period === 'months') return true;
    const now = new Date();
    if (period === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      return t >= start;
    }
    if (period === 'custom') {
      const start = customFrom ? new Date(`${customFrom}T00:00:00`).getTime() : 0;
      const end = customTo ? new Date(`${customTo}T23:59:59.999`).getTime() : Date.now();
      return t >= start && t <= end;
    }
    return true;
  };

  // Счётчик рефералов по userId
  const referralsByUser = useMemo(() => {
    const map: Record<string, number> = {};
    for (const u of users) {
      if (u.referred_by) {
        map[u.referred_by] = (map[u.referred_by] || 0) + 1;
      }
    }
    return map;
  }, [users]);

  // Отфильтрованный список клиентов
  const filteredUsers = useMemo(() => {
    const now = Date.now();
    const todayStart = new Date(
      new Date().getFullYear(),
      new Date().getMonth(),
      new Date().getDate()
    ).getTime();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    const q = searchQuery.trim().toLowerCase();

    return users.filter((u) => {
      const code = String(u.plan_code || 'free').toLowerCase();
      if (planFilter !== 'all' && code !== planFilter) return false;

      if (quickFilter === 'expiring') {
        if (!u.subscription_expires_at) return false;
        const exp = new Date(u.subscription_expires_at).getTime();
        if (exp <= now || exp - now > threeDaysMs) return false;
      }
      if (quickFilter === 'activeToday') {
        const last = u.last_active_at ? new Date(u.last_active_at).getTime() : 0;
        if (last < todayStart) return false;
      }

      if (q) {
        const hay = `${u.display_name || ''} ${u.first_name || ''} ${u.username || ''} ${u.telegram_id || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, planFilter, quickFilter, searchQuery]);

  // Открытие внутреннего профиля клиента
  const openClientProfile = (u: AdminUserRow) => {
    setSelectedUser(u);
    const code = String(u.plan_code || 'free').toLowerCase();
    setEditPlan(code);
    setEditDays(code === 'week' ? 7 : code === 'year' ? 365 : 30);
    setEditFree(Number(u.free_deep_readings_left || 0));
    setEditPaid(Number(u.paid_deep_readings_left || 0));
    setEditNotes(u.crm_notes || '');
    setRecordPayment(false);
    setPaymentAmountByn(code === 'sos' ? '4.99' : code === 'week' ? '7.99' : code === 'year' ? '89.99' : '14.99');
    setClientSaveMsg('');
  };

  const handleSaveClient = async () => {
    if (!selectedUser) return;
    setSavingClient(true);
    setClientSaveMsg('');
    try {
      const res = await fetch('/api/admin/client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminTelegramId: getAdminTelegramId(),
          userId: selectedUser.id,
          plan_code: editPlan,
          subscription_days: ['week', 'month', 'year'].includes(editPlan) ? Number(editDays || 30) : 0,
          free_deep_readings_left: Number(editFree || 0),
          paid_deep_readings_left: Number(editPaid || 0),
          crm_notes: editNotes,
          record_payment: recordPayment,
          payment_amount_byn: recordPayment ? Number(paymentAmountByn || 0) : 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Ошибка сохранения');
      const updated = data.user as AdminUserRow;
      setUsers((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      setSelectedUser(updated);
      if (data.order) {
        setOrders((prev) => [data.order as AdminOrderRow, ...prev]);
      }
      setRecordPayment(false);
      setClientSaveMsg(
        data.order
          ? 'Сохранено и записано в доход ✓'
          : 'Изменения сохранены ✓'
      );
    } catch (e: unknown) {
      setClientSaveMsg(e instanceof Error ? e.message : 'Ошибка');
    } finally {
      setSavingClient(false);
    }
  };

  // Заказы выбранного клиента
  const selectedUserOrders = useMemo(() => {
    if (!selectedUser) return [];
    return paidOrders.filter((o) => o.user_id === selectedUser.id);
  }, [selectedUser, paidOrders]);

  // Воронка конверсии за выбранный период
  const funnelStats = useMemo(() => {
    const cohort = users.filter((u) => isInPeriod(u.created_at));
    const paidUserIds = new Set(
      paidOrders.map((o) => o.user_id).filter(Boolean)
    );
    const entered = cohort.length;
    const onboarded = cohort.filter((u) => Boolean(u.birth_date)).length;
    const paid = cohort.filter(
      (u) =>
        paidUserIds.has(u.id) ||
        ['sos', 'week', 'month', 'year'].includes(String(u.plan_code || ''))
    ).length;
    const openedPaywall = cohort.filter(
      (u) =>
        Boolean(u.paywall_opened_at) ||
        paidUserIds.has(u.id) ||
        ['sos', 'week', 'month', 'year'].includes(String(u.plan_code || ''))
    ).length;

    const pct = (part: number, total: number) =>
      total > 0 ? Math.round((part / total) * 100) : 0;

    const freeCohort = cohort.filter(
      (u) => !['week', 'month', 'year'].includes(String(u.plan_code || ''))
    );
    const left3Plus = freeCohort.filter(
      (u) => Number(u.free_deep_readings_left ?? 3) >= 3
    ).length;
    const left2 = freeCohort.filter(
      (u) => Number(u.free_deep_readings_left ?? 3) === 2
    ).length;
    const left1 = freeCohort.filter(
      (u) => Number(u.free_deep_readings_left ?? 3) === 1
    ).length;
    const left0 = freeCohort.filter(
      (u) => Number(u.free_deep_readings_left ?? 3) <= 0
    ).length;

    return {
      entered,
      onboarded,
      openedPaywall,
      paid,
      onboardedPct: pct(onboarded, entered),
      paywallPct: pct(openedPaywall, entered),
      paidPct: pct(paid, entered),
      paywallToPaidPct: pct(paid, openedPaywall),
      left3Plus,
      left2,
      left1,
      left0,
    };
  }, [users, paidOrders, isInPeriod]);

  // Аналитика по периоду: Приход / Уход
  const flowStats = useMemo(() => {
    const newUsers = users.filter((u) => isInPeriod(u.created_at));
    const churned = users.filter((u) => {
      if (!u.subscription_expires_at) return false;
      const exp = new Date(u.subscription_expires_at).getTime();
      return exp <= Date.now() && isInPeriod(u.subscription_expires_at);
    });
    const newSubs = paidOrders.filter(
      (o) => ['week', 'month', 'year'].includes(String(o.plan_code || '')) && isInPeriod(o.created_at)
    );

    // По месяцам (с 01 по 01)
    const monthMap: Record<string, { plusUsers: number; plusSubs: number; minusSubs: number }> = {};
    for (const u of users) {
      const mk = getMonthKey(u.created_at);
      if (mk) {
        monthMap[mk] = monthMap[mk] || { plusUsers: 0, plusSubs: 0, minusSubs: 0 };
        monthMap[mk].plusUsers += 1;
      }
      if (u.subscription_expires_at && new Date(u.subscription_expires_at).getTime() <= Date.now()) {
        const emk = getMonthKey(u.subscription_expires_at);
        if (emk) {
          monthMap[emk] = monthMap[emk] || { plusUsers: 0, plusSubs: 0, minusSubs: 0 };
          monthMap[emk].minusSubs += 1;
        }
      }
    }
    for (const o of paidOrders) {
      if (['week', 'month', 'year'].includes(String(o.plan_code || ''))) {
        const mk = getMonthKey(o.created_at);
        if (mk) {
          monthMap[mk] = monthMap[mk] || { plusUsers: 0, plusSubs: 0, minusSubs: 0 };
          monthMap[mk].plusSubs += 1;
        }
      }
    }

    const months = Object.entries(monthMap).sort((a, b) => b[0].localeCompare(a[0]));

    const expiringSoon = users
      .filter((u) => {
        if (!u.subscription_expires_at) return false;
        const exp = new Date(u.subscription_expires_at).getTime();
        return exp > Date.now() && exp - Date.now() <= 7 * 24 * 60 * 60 * 1000;
      })
      .sort(
        (a, b) =>
          new Date(a.subscription_expires_at!).getTime() -
          new Date(b.subscription_expires_at!).getTime()
      );

    return {
      plusUsers: newUsers.length,
      plusSubs: newSubs.length,
      minusSubs: churned.length,
      months,
      expiringSoon,
    };
  }, [users, paidOrders, period, customFrom, customTo]);

  // Аналитика: Доход
  const revenueStats = useMemo(() => {
    const sourceOrders = paidOrders.filter((o) =>
      revenueSource === 'all'
        ? true
        : revenueSource === 'stars'
        ? isStarsOrder(o)
        : !isStarsOrder(o)
    );
    const filteredOrders = sourceOrders.filter((o) => isInPeriod(o.created_at));
    const totalByn = filteredOrders.reduce((s, o) => s + getOrderByn(o), 0);
    const totalRub = filteredOrders.reduce((s, o) => s + getOrderRub(o), 0);
    const totalStars = filteredOrders.reduce((s, o) => s + getOrderStars(o), 0);
    const avgByn = filteredOrders.length > 0 ? totalByn / filteredOrders.length : 0;

    const payingUserIds = new Set(sourceOrders.map((o) => o.user_id));
    const conversion = users.length > 0 ? (payingUserIds.size / users.length) * 100 : 0;
    const allTimeByn = sourceOrders.reduce((s, o) => s + getOrderByn(o), 0);
    const arpuByn = users.length > 0 ? allTimeByn / users.length : 0;

    const monthMap: Record<string, { byn: number; rub: number; stars: number; count: number }> = {};
    for (const o of sourceOrders) {
      const mk = getMonthKey(o.created_at);
      if (!mk) continue;
      monthMap[mk] = monthMap[mk] || { byn: 0, rub: 0, stars: 0, count: 0 };
      monthMap[mk].byn += getOrderByn(o);
      monthMap[mk].rub += getOrderRub(o);
      monthMap[mk].stars += getOrderStars(o);
      monthMap[mk].count += 1;
    }
    const months = Object.entries(monthMap).sort((a, b) => b[0].localeCompare(a[0]));

    return {
      count: filteredOrders.length,
      totalByn,
      totalRub,
      totalStars,
      avgByn,
      conversion,
      arpuByn,
      months,
    };
  }, [paidOrders, revenueSource, users.length, period, customFrom, customTo]);

  // Аналитика: Подписки (тарифы, методы, время суток)
  const subsStats = useMemo(() => {
    const filteredOrders = paidOrders.filter((o) => isInPeriod(o.created_at));
    const byPlan: Record<string, { count: number; byn: number }> = {};
    const byProvider: Record<string, { count: number; byn: number }> = {};
    const byTimeBucket: Record<string, number> = {
      '🌅 Утро (06–12)': 0,
      '☀️ День (12–18)': 0,
      '🌆 Вечер (18–00)': 0,
      '🌙 Ночь (00–06)': 0,
    };
    const byHour: Record<number, number> = {};

    for (const o of filteredOrders) {
      const p = String((o as unknown as { product_code?: string }).product_code || o.plan_code || 'sos');
      byPlan[p] = byPlan[p] || { count: 0, byn: 0 };
      byPlan[p].count += 1;
      byPlan[p].byn += getOrderByn(o);

      const prov = String((o as unknown as { payment_method?: string }).payment_method || o.provider || 'manual');
      byProvider[prov] = byProvider[prov] || { count: 0, byn: 0 };
      byProvider[prov].count += 1;
      byProvider[prov].byn += getOrderByn(o);

      if (o.created_at) {
        const h = new Date(o.created_at).getHours();
        byHour[h] = (byHour[h] || 0) + 1;
        if (h >= 6 && h < 12) byTimeBucket['🌅 Утро (06–12)'] += 1;
        else if (h >= 12 && h < 18) byTimeBucket['☀️ День (12–18)'] += 1;
        else if (h >= 18) byTimeBucket['🌆 Вечер (18–00)'] += 1;
        else byTimeBucket['🌙 Ночь (00–06)'] += 1;
      }
    }

    let peakHour = '—';
    let maxH = 0;
    for (const [h, cnt] of Object.entries(byHour)) {
      if (cnt > maxH) {
        maxH = cnt;
        peakHour = `${String(h).padStart(2, '0')}:00–${String((Number(h) + 1) % 24).padStart(2, '0')}:00 (${cnt})`;
      }
    }

    const monthMap: Record<string, Record<string, number>> = {};
    for (const o of paidOrders) {
      const mk = getMonthKey(o.created_at);
      if (!mk) continue;
      monthMap[mk] = monthMap[mk] || {};
      const p = String((o as unknown as { product_code?: string }).product_code || o.plan_code || 'sos');
      monthMap[mk][p] = (monthMap[mk][p] || 0) + 1;
    }
    const months = Object.entries(monthMap).sort((a, b) => b[0].localeCompare(a[0]));

    return {
      total: filteredOrders.length,
      byPlan: Object.entries(byPlan).sort((a, b) => b[1].count - a[1].count),
      byProvider: Object.entries(byProvider).sort((a, b) => b[1].count - a[1].count),
      byTimeBucket: Object.entries(byTimeBucket),
      peakHour,
      months,
    };
  }, [paidOrders, period, customFrom, customTo]);

  // Отправка рассылки
  const handleSendBroadcast = async () => {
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
          text: broadcastText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Ошибка рассылки');
      setStatusMsg(`Отправлено: ${data.sentCount ?? data.sent ?? 0}`);
      setBroadcastText('');
    } catch (e: unknown) {
      setStatusMsg(e instanceof Error ? e.message : 'Ошибка рассылки');
    } finally {
      setSending(false);
    }
  };

  // Единая панель выбора периода (Сегодня -> По месяцам -> Свой период -> За всё время)
  const renderPeriodSelector = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-4 gap-1.5">
        {(
          [
            { key: 'today', label: 'Сегодня' },
            { key: 'months', label: 'По месяцам' },
            { key: 'custom', label: 'Период' },
            { key: 'all', label: 'Всё время' },
          ] as { key: PeriodMode; label: string }[]
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setPeriod(item.key)}
            className={`py-2 px-1 rounded-xl text-[11px] font-medium border transition-colors ${
              period === item.key
                ? 'bg-[#E6C27A]/20 border-[#E6C27A] text-[#E6C27A]'
                : 'bg-[#0B0D1E]/70 border-white/10 text-[#9DA3C2]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {period === 'custom' && (
        <div className="grid grid-cols-2 gap-2.5">
          <label className="min-w-0 block text-[10px] text-[#9DA3C2] space-y-1">
            <span>От</span>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="w-full min-w-0 max-w-full box-border rounded-xl bg-[#0B0D1E] border border-white/15 px-2 py-2 text-[11px] text-[#F7F5F0]"
            />
          </label>
          <label className="min-w-0 block text-[10px] text-[#9DA3C2] space-y-1">
            <span>До</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="w-full min-w-0 max-w-full box-border rounded-xl bg-[#0B0D1E] border border-white/15 px-2 py-2 text-[11px] text-[#F7F5F0]"
            />
          </label>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4 pb-8">
      {/* Шапка CRM */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-[10px] uppercase tracking-[0.25em] text-[#E6C27A]">
            LUNÉA CRM
          </span>
          <h2 className="text-lg font-semibold text-[#F7F5F0]">
            Панель управления
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadCrm}
            className="text-xs px-3 py-1.5 rounded-xl bg-white/10 text-[#F7F5F0]"
          >
            ↻
          </button>
          <button
            type="button"
            onClick={onBack}
            className="text-xs px-3 py-1.5 rounded-xl bg-white/10 text-[#9DA3C2]"
          >
            Назад
          </button>
        </div>
      </div>

      {/* Навигация по 5 вкладкам */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {(
          [
            { key: 'clients', label: '👥 Клиенты' },
            { key: 'flow', label: '🔄 Приход/Уход' },
            { key: 'revenue', label: '💰 Доход' },
            { key: 'subs', label: '📊 Подписки' },
            { key: 'broadcast', label: '📣 Рассылка' },
          ] as { key: CrmTab; label: string }[]
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3 py-2 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
              tab === t.key
                ? 'bg-[#E6C27A]/20 border-[#E6C27A] text-[#E6C27A]'
                : 'bg-[#141833]/80 border-white/10 text-[#9DA3C2]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-400/30 p-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="lunea-card rounded-3xl p-6 text-center text-xs text-[#9DA3C2]">
          Загружаем данные CRM...
        </div>
      ) : (
        <>
          {/* ВКЛАДКА 1: КЛИЕНТЫ */}
          {tab === 'clients' && (
            <div className="space-y-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск по имени, @username или Telegram ID..."
                className="w-full rounded-2xl bg-[#141833] border border-white/15 px-3.5 py-2.5 text-xs text-[#F7F5F0] placeholder:text-[#9DA3C2]"
              />

              {/* Фильтр по тарифам */}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { key: 'all', label: `Все (${users.length})` },
                    { key: 'free', label: '🌅 Рассвет' },
                    { key: 'sos', label: '✨ Искра' },
                    { key: 'week', label: '🌌 Сумерки' },
                    { key: 'month', label: '🌕 Полнолуние' },
                    { key: 'year', label: '🌑 Затмение' },
                  ] as { key: PlanFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setPlanFilter(f.key)}
                    className={`px-3 py-1.5 rounded-full text-[11px] whitespace-nowrap border ${
                      planFilter === f.key
                        ? 'bg-[#E6C27A]/20 border-[#E6C27A] text-[#E6C27A]'
                        : 'bg-[#0B0D1E]/70 border-white/10 text-[#9DA3C2]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Быстрые фильтры */}
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setQuickFilter(quickFilter === 'expiring' ? 'none' : 'expiring')
                  }
                  className={`px-3 py-1.5 rounded-xl text-[11px] border ${
                    quickFilter === 'expiring'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#0B0D1E]/60 border-white/10 text-[#9DA3C2]'
                  }`}
                >
                  ⏳ Истекают ≤ 3 дня
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setQuickFilter(quickFilter === 'activeToday' ? 'none' : 'activeToday')
                  }
                  className={`px-3 py-1.5 rounded-xl text-[11px] border ${
                    quickFilter === 'activeToday'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#0B0D1E]/60 border-white/10 text-[#9DA3C2]'
                  }`}
                >
                  🟢 Активные сегодня
                </button>
              </div>

              {/* Список клиентов */}
              <div className="space-y-2">
                {filteredUsers.length === 0 ? (
                  <div className="lunea-card rounded-2xl p-4 text-center text-xs text-[#9DA3C2]">
                    Клиенты по этому фильтру не найдены
                  </div>
                ) : (
                  filteredUsers.map((u) => {
                    const code = String(u.plan_code || 'free').toLowerCase();
                    const totalLeft =
                      Number(u.free_deep_readings_left || 0) +
                      Number(u.paid_deep_readings_left || 0);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => openClientProfile(u)}
                        className="w-full text-left lunea-card rounded-2xl p-3.5 border border-white/10 hover:border-[#E6C27A]/50 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#F7F5F0] truncate">
                              {u.display_name || u.first_name || 'Без имени'}
                            </p>
                            <p className="text-[11px] text-[#9DA3C2] truncate">
                              {u.username ? `@${u.username}` : `ID: ${u.telegram_id}`}
                            </p>
                          </div>
                          <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#E6C27A]/15 border border-[#E6C27A]/30 text-[#E6C27A] shrink-0">
                            {PLAN_LABELS[code] || code}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-[#9DA3C2]">
                          <span>
                            {['week', 'month', 'year'].includes(code)
                              ? `До ${formatDate(u.subscription_expires_at)}`
                              : `Разборов: ${totalLeft}`}
                          </span>
                          <span>Вход: {formatDate(u.last_active_at || u.created_at)}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ВКЛАДКА 2: ПРИХОД / УХОД */}
          {tab === 'flow' && (
            <div className="space-y-3">
              {renderPeriodSelector()}

              <div className="grid grid-cols-3 gap-2">
                <div className="lunea-card rounded-2xl p-3">
                  <p className="text-[10px] text-[#9DA3C2]">Новых клиентов</p>
                  <p className="text-lg font-semibold text-emerald-300 mt-0.5">
                    +{flowStats.plusUsers}
                  </p>
                </div>
                <div className="lunea-card rounded-2xl p-3">
                  <p className="text-[10px] text-[#9DA3C2]">Новых подписок</p>
                  <p className="text-lg font-semibold text-[#E6C27A] mt-0.5">
                    +{flowStats.plusSubs}
                  </p>
                </div>
                <div className="lunea-card rounded-2xl p-3">
                  <p className="text-[10px] text-[#9DA3C2]">Истекло подписок</p>
                  <p className="text-lg font-semibold text-rose-300 mt-0.5">
                    -{flowStats.minusSubs}
                  </p>
                </div>
              </div>

              {period === 'months' && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#F7F5F0] px-1">
                    Динамика по месяцам (с 01 по 01)
                  </p>
                  {flowStats.months.map(([mk, val]) => (
                    <div
                      key={mk}
                      className="lunea-card rounded-2xl p-3.5 border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#F7F5F0] capitalize">
                          {formatMonthTitle(mk)}
                        </p>
                        <p className="text-[11px] text-[#9DA3C2]">
                          {formatMonthRange(mk)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-xs shrink-0">
                        <span className="text-emerald-300">+{val.plusUsers} кл.</span>
                        <span className="text-[#E6C27A]">+{val.plusSubs} подп.</span>
                        <span className="text-rose-300">-{val.minusSubs} ух.</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Воронка конверсии */}
              <div className="lunea-card rounded-2xl p-3.5 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#F7F5F0]">
                    🎯 Воронка за период
                  </p>
                  <span className="text-[11px] text-[#E6C27A]">
                    Оплата из пейволла: {funnelStats.paywallToPaidPct}%
                  </span>
                </div>
                <div className="space-y-2">
                  {[
                    {
                      label: '1. Зашли в приложение',
                      val: funnelStats.entered,
                      pct: funnelStats.entered > 0 ? 100 : 0,
                      bar: 'bg-[#9DA3C2]/60',
                    },
                    {
                      label: '2. Прошли онбординг',
                      val: funnelStats.onboarded,
                      pct: funnelStats.onboardedPct,
                      bar: 'bg-sky-400/70',
                    },
                    {
                      label: '3. Открыли окно оплаты',
                      val: funnelStats.openedPaywall,
                      pct: funnelStats.paywallPct,
                      bar: 'bg-[#E6C27A]/80',
                    },
                    {
                      label: '4. Оплатили тариф',
                      val: funnelStats.paid,
                      pct: funnelStats.paidPct,
                      bar: 'bg-emerald-400/80',
                    },
                    {
                      label: '↳ Дошли до 0 бесплатных разборов',
                      val: funnelStats.left0,
                      pct: funnelStats.entered > 0 ? Math.round((funnelStats.left0 / funnelStats.entered) * 100) : 0,
                      bar: 'bg-[#D98A9C]/80',
                    },
                  ].map((step) => (
                    <div key={step.label} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#C8CCE0]">{step.label}</span>
                        <span className="text-[#F7F5F0] font-medium">
                          {step.val}{' '}
                          <span className="text-[#9DA3C2]">({step.pct}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${step.bar}`}
                          style={{ width: `${Math.max(step.pct, step.val > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lunea-card rounded-2xl p-3.5 space-y-2">
                <p className="text-xs font-semibold text-[#F7F5F0]">
                  ⏳ Истекают в ближайшие 7 дней ({flowStats.expiringSoon.length})
                </p>
                {flowStats.expiringSoon.length === 0 ? (
                  <p className="text-xs text-[#9DA3C2]">Нет истекающих подписок</p>
                ) : (
                  flowStats.expiringSoon.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => openClientProfile(u)}
                      className="w-full flex items-center justify-between text-xs py-1.5 border-b border-white/5 last:border-0 text-left"
                    >
                      <span className="text-[#F7F5F0] truncate">
                        {u.display_name || u.first_name || u.telegram_id}
                      </span>
                      <span className="text-amber-300 shrink-0">
                        до {formatDate(u.subscription_expires_at)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ВКЛАДКА 3: ДОХОД */}
          {tab === 'revenue' && (
            <div className="space-y-3">
              {renderPeriodSelector()}

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'fiat', label: 'Fiat' },
                    { key: 'stars', label: 'Stars ⭐' },
                  ] as { key: RevenueSource; label: string }[]
                ).map((src) => (
                  <button
                    key={src.key}
                    type="button"
                    onClick={() => setRevenueSource(src.key)}
                    className={`py-2 rounded-xl text-xs font-medium border transition-colors ${
                      revenueSource === src.key
                        ? 'bg-[#E6C27A]/20 border-[#E6C27A] text-[#E6C27A]'
                        : 'bg-[#0B0D1E]/70 border-white/10 text-[#9DA3C2]'
                    }`}
                  >
                    {src.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="lunea-card rounded-2xl p-3.5">
                  <p className="text-[10px] text-[#9DA3C2]">Выручка за период</p>
                  {revenueSource === 'stars' ? (
                    <>
                      <p className="text-lg font-semibold text-[#E6C27A] mt-0.5">
                        {revenueStats.totalStars} ⭐
                      </p>
                      <p className="text-[11px] text-[#9DA3C2]">
                        ≈ {revenueStats.totalByn.toFixed(2)} BYN
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-lg font-semibold text-[#E6C27A] mt-0.5">
                        {revenueStats.totalByn.toFixed(2)} BYN
                      </p>
                      <p className="text-[11px] text-[#9DA3C2]">
                        ≈ {Math.round(revenueStats.totalRub)} ₽
                        {revenueSource === 'all' && revenueStats.totalStars > 0
                          ? ` · ${revenueStats.totalStars} ⭐`
                          : ''}
                      </p>
                    </>
                  )}
                </div>
                <div className="lunea-card rounded-2xl p-3.5">
                  <p className="text-[10px] text-[#9DA3C2]">Оплат / Средний чек</p>
                  <p className="text-lg font-semibold text-[#F7F5F0] mt-0.5">
                    {revenueStats.count} шт.
                  </p>
                  <p className="text-[11px] text-[#9DA3C2]">
                    Чек: {revenueStats.avgByn.toFixed(2)} BYN
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="lunea-card rounded-2xl p-3">
                  <p className="text-[10px] text-[#9DA3C2]">Конверсия в оплату</p>
                  <p className="text-sm font-semibold text-emerald-300 mt-0.5">
                    {revenueStats.conversion.toFixed(1)}%
                  </p>
                </div>
                <div className="lunea-card rounded-2xl p-3">
                  <p className="text-[10px] text-[#9DA3C2]">ARPU (доход / клиент)</p>
                  <p className="text-sm font-semibold text-[#F7F5F0] mt-0.5">
                    {revenueStats.arpuByn.toFixed(2)} BYN
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#F7F5F0] px-1">
                  Доход по месяцам (с 01 по 01 число)
                </p>
                {revenueStats.months.length === 0 ? (
                  <div className="lunea-card rounded-2xl p-3.5 text-xs text-[#9DA3C2]">
                    Оплат пока нет
                  </div>
                ) : (
                  revenueStats.months.map(([mk, val]) => (
                    <div
                      key={mk}
                      className="lunea-card rounded-2xl p-3.5 border border-white/10 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F7F5F0] capitalize">
                          {formatMonthTitle(mk)}
                        </p>
                        <p className="text-[11px] text-[#9DA3C2] mt-0.5">
                          {formatMonthRange(mk)} · {val.count} оплат
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-base font-bold text-[#E6C27A]">
                          {val.byn.toFixed(2)} BYN
                        </p>
                        <p className="text-[11px] text-[#9DA3C2]">
                          ≈ {Math.round(val.rub)} ₽
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ВКЛАДКА 4: ПОДПИСКИ (АНАЛИТИКА) */}
          {tab === 'subs' && (
            <div className="space-y-3">
              {renderPeriodSelector()}

              <div className="lunea-card rounded-2xl p-3.5 space-y-2">
                <p className="text-xs font-semibold text-[#F7F5F0]">
                  Популярность тарифов ({subsStats.total} покупок)
                </p>
                {subsStats.byPlan.length === 0 ? (
                  <p className="text-xs text-[#9DA3C2]">Нет данных за период</p>
                ) : (
                  subsStats.byPlan.map(([code, val]) => (
                    <div
                      key={code}
                      className="flex items-center justify-between text-xs py-1 border-b border-white/5 last:border-0"
                    >
                      <span className="text-[#F7F5F0]">{PLAN_LABELS[code] || code}</span>
                      <span className="text-[#E6C27A]">
                        {val.count} шт. · {val.byn.toFixed(2)} BYN
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="lunea-card rounded-2xl p-3.5 space-y-2">
                <p className="text-xs font-semibold text-[#F7F5F0]">Способы оплаты</p>
                {subsStats.byProvider.length === 0 ? (
                  <p className="text-xs text-[#9DA3C2]">Нет данных за период</p>
                ) : (
                  subsStats.byProvider.map(([prov, val]) => (
                    <div
                      key={prov}
                      className="flex items-center justify-between text-xs py-1 border-b border-white/5 last:border-0"
                    >
                      <span className="text-[#F7F5F0]">
                        {PROVIDER_LABELS[prov] || prov}
                      </span>
                      <span className="text-[#9DA3C2]">
                        {val.count} шт. ({val.byn.toFixed(2)} BYN)
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="lunea-card rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#F7F5F0]">Время покупок</p>
                  <span className="text-[11px] text-[#E6C27A]">Пик: {subsStats.peakHour}</span>
                </div>
                {subsStats.byTimeBucket.map(([label, cnt]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between text-xs py-1 border-b border-white/5 last:border-0"
                  >
                    <span className="text-[#F7F5F0]">{label}</span>
                    <span className="text-[#9DA3C2]">{cnt} покупок</span>
                  </div>
                ))}
              </div>

              {period === 'months' && (
                <div className="lunea-card rounded-2xl p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-[#F7F5F0]">
                    Покупки по месяцам
                  </p>
                  {subsStats.months.map(([mk, map]) => (
                    <div
                      key={mk}
                      className="py-1.5 border-b border-white/5 last:border-0 space-y-1"
                    >
                      <p className="text-xs text-[#F7F5F0] capitalize">
                        {formatMonthTitle(mk)}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(map).map(([code, cnt]) => (
                          <span
                            key={code}
                            className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-[#E6C27A]"
                          >
                            {PLAN_LABELS[code] || code}: {cnt}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ВКЛАДКА 5: РАССЫЛКА */}
          {tab === 'broadcast' && (
            <div className="lunea-card rounded-3xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[#F7F5F0]">
                Рассылка в Telegram
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { key: 'all', label: 'Всем' },
                    { key: 'free', label: 'Бесплатным' },
                    { key: 'paid', label: 'Платным' },
                    { key: 'expiring', label: '⏳ Истекают ≤ 3 дня' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setSegment(s.key)}
                    className={`py-2 rounded-xl text-xs border ${
                      segment === s.key
                        ? 'bg-[#E6C27A]/20 border-[#E6C27A] text-[#E6C27A]'
                        : 'bg-[#0B0D1E] border-white/10 text-[#9DA3C2]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={4}
                value={broadcastText}
                onChange={(e) => setBroadcastText(e.target.value)}
                placeholder="Текст сообщения для рассылки..."
                className="w-full rounded-2xl bg-[#0B0D1E] border border-white/15 p-3 text-xs text-[#F7F5F0]"
              />
              {statusMsg && (
                <p className="text-xs text-[#E6C27A]">{statusMsg}</p>
              )}
              <button
                type="button"
                disabled={sending || !broadcastText.trim()}
                onClick={handleSendBroadcast}
                className="w-full py-3 rounded-full lunea-gold-btn text-xs font-semibold disabled:opacity-50"
              >
                {sending ? 'Отправляем...' : 'Отправить рассылку ✨'}
              </button>
            </div>
          )}
        </>
      )}

      {/* ВНУТРЕННИЙ ПРОФИЛЬ КЛИЕНТА (МОДАЛКА) */}
      {selectedUser && (
        <div
          onClick={() => setSelectedUser(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#141833] border border-[#E6C27A]/40 p-4 space-y-3.5 max-h-[88vh] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#E6C27A]">
                  ПРОФИЛЬ КЛИЕНТА
                </span>
                <h3 className="text-base font-semibold text-[#F7F5F0]">
                  {selectedUser.display_name || selectedUser.first_name || 'Без имени'}
                </h3>
                <p className="text-xs text-[#9DA3C2]">
                  {selectedUser.username ? `@${selectedUser.username} · ` : ''}
                  TG ID: {selectedUser.telegram_id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="text-xs px-2.5 py-1 rounded-lg bg-white/10 text-[#9DA3C2]"
              >
                Закрыть
              </button>
            </div>

            {/* Общая инфа */}
            <div className="grid grid-cols-2 gap-2 text-[11px] rounded-2xl bg-[#0B0D1E]/80 border border-white/10 p-3">
              <div>
                <p className="text-[#9DA3C2]">Регистрация</p>
                <p className="text-[#F7F5F0]">{formatDate(selectedUser.created_at)}</p>
              </div>
              <div>
                <p className="text-[#9DA3C2]">Активность</p>
                <p className="text-[#F7F5F0]">{formatDateTime(selectedUser.last_active_at)}</p>
              </div>
              <div>
                <p className="text-[#9DA3C2]">Рождение / Город</p>
                <p className="text-[#F7F5F0] truncate">
                  {selectedUser.birth_date || '—'} · {selectedUser.birth_city || '—'}
                </p>
              </div>
              <div>
                <p className="text-[#9DA3C2]">Пригласил друзей</p>
                <p className="text-[#E6C27A] font-semibold">
                  {referralsByUser[selectedUser.id] || 0}
                </p>
              </div>
            </div>

            {/* Ручная смена тарифа и разборов (без оплаты) */}
            <div className="rounded-2xl bg-[#0B0D1E]/80 border border-[#E6C27A]/25 p-3 space-y-2.5">
              <p className="text-xs font-semibold text-[#E6C27A]">
                Ручное управление тарифом (без оплаты)
              </p>

              <div className="grid grid-cols-2 gap-2">
                <label className="text-[10px] text-[#9DA3C2] space-y-1">
                  <span>Тариф</span>
                  <select
                    value={editPlan}
                    onChange={(e) => {
                      const v = e.target.value;
                      setEditPlan(v);
                      if (v === 'sos') setPaymentAmountByn('4.99');
                      if (v === 'week') { setEditDays(7); setPaymentAmountByn('7.99'); }
                      if (v === 'month') { setEditDays(30); setPaymentAmountByn('14.99'); }
                      if (v === 'year') { setEditDays(365); setPaymentAmountByn('89.99'); }
                    }}
                    className="w-full rounded-xl bg-[#141833] border border-white/15 px-2.5 py-2 text-xs text-[#F7F5F0]"
                  >
                    <option value="free">🌅 Рассвет</option>
                    <option value="sos">✨ Искра</option>
                    <option value="week">🌌 Сумерки</option>
                    <option value="month">🌕 Полнолуние</option>
                    <option value="year">🌑 Затмение</option>
                  </select>
                </label>

                {['week', 'month', 'year'].includes(editPlan) ? (
                  <label className="text-[10px] text-[#9DA3C2] space-y-1">
                    <span>Выдать на дней</span>
                    <input
                      type="number"
                      min={1}
                      value={editDays}
                      onChange={(e) => setEditDays(Number(e.target.value))}
                      className="w-full rounded-xl bg-[#141833] border border-white/15 px-2.5 py-2 text-xs text-[#F7F5F0]"
                    />
                  </label>
                ) : (
                  <div className="text-[10px] text-[#9DA3C2] flex items-end pb-2">
                    Подписка будет снята
                  </div>
                )}
              </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!selectedUser) return;
                    try {
                      const res = await fetch('/api/admin/subscription', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          'x-telegram-id': String(getAdminTelegramId() || ''),
                        },
                        body: JSON.stringify({
                          user_id: selectedUser.id,
                          action: 'revoke',
                          reason: 'Manual revoke in CRM',
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error || 'Не удалось снять подписку');
                      const nextUser = {
                        ...selectedUser,
                        plan_code: 'free',
                        subscription_expires_at: null,
                      };
                      setSelectedUser(nextUser);
                      setEditPlan('free');
                      setUsers((prev) =>
                        prev.map((u) => (u.id === selectedUser.id ? nextUser : u))
                      );
                    } catch (e) {
                      alert(e instanceof Error ? e.message : 'Ошибка снятия подписки');
                    }
                  }}
                  className="w-full py-2 rounded-xl bg-rose-500/15 border border-rose-400/35 text-rose-200 text-xs font-medium active:scale-[0.99] transition"
                >
                  Убрать подписку (Free)
                </button>

              <div className="grid grid-cols-2 gap-2">
                <label className="text-[10px] text-[#9DA3C2] space-y-1">
                  <span>Бесплатных разборов</span>
                  <input
                    type="number"
                    min={0}
                    value={editFree}
                    onChange={(e) => setEditFree(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#141833] border border-white/15 px-2.5 py-2 text-xs text-[#F7F5F0]"
                  />
                </label>
                <label className="text-[10px] text-[#9DA3C2] space-y-1">
                  <span>Платных разборов</span>
                  <input
                    type="number"
                    min={0}
                    value={editPaid}
                    onChange={(e) => setEditPaid(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#141833] border border-white/15 px-2.5 py-2 text-xs text-[#F7F5F0]"
                  />
                </label>
              </div>

              <label className="block text-[10px] text-[#9DA3C2] space-y-1">
                <span>Заметка админа (видна только тебе)</span>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Например: VIP, тест, писала в поддержку..."
                  className="w-full rounded-xl bg-[#141833] border border-white/15 px-2.5 py-2 text-xs text-[#F7F5F0]"
                />
              </label>

              <div className="rounded-xl bg-[#141833]/90 border border-white/10 p-2.5 space-y-2">
                <label className="flex items-center gap-2 text-xs text-[#F7F5F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recordPayment}
                    onChange={(e) => setRecordPayment(e.target.checked)}
                    className="rounded accent-[#E6C27A]"
                  />
                  <span>Записать в доход (оплата напрямую)</span>
                </label>
                {recordPayment && (
                  <label className="block text-[10px] text-[#9DA3C2] space-y-1">
                    <span>Сумма оплаты (BYN)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={paymentAmountByn}
                      onChange={(e) => setPaymentAmountByn(e.target.value)}
                      className="w-full rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/40 px-2.5 py-2 text-xs text-[#F7F5F0]"
                    />
                  </label>
                )}
              </div>

              {clientSaveMsg && (
                <p className="text-xs text-emerald-300">{clientSaveMsg}</p>
              )}

              <button
                type="button"
                disabled={savingClient}
                onClick={handleSaveClient}
                className="w-full py-2.5 rounded-full lunea-gold-btn text-xs font-semibold disabled:opacity-50"
              >
                {savingClient ? 'Сохраняем...' : 'Сохранить изменения ✓'}
              </button>
            </div>

            {/* История оплат клиента */}
            <div className="rounded-2xl bg-[#0B0D1E]/80 border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#F7F5F0]">
                  Оплаты клиента ({selectedUserOrders.length})
                </p>
                <span className="text-xs font-semibold text-[#E6C27A]">
                  LTV:{' '}
                  {selectedUserOrders
                    .reduce((s, o) => s + getOrderByn(o), 0)
                    .toFixed(2)}{' '}
                  BYN
                </span>
              </div>
              {selectedUserOrders.length === 0 ? (
                <p className="text-xs text-[#9DA3C2]">Оплат пока не было</p>
              ) : (
                <div className="space-y-1.5">
                  {selectedUserOrders.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between text-[11px] py-1 border-b border-white/5 last:border-0"
                    >
                      <div>
                        <p className="text-[#F7F5F0]">
                          {PLAN_LABELS[String(o.plan_code || '')] || o.plan_code}
                        </p>
                        <p className="text-[10px] text-[#9DA3C2]">
                          {PROVIDER_LABELS[String(o.provider || '')] || o.provider || '—'} ·{' '}
                          {formatDateTime(o.created_at)}
                        </p>
                      </div>
                      <span className="text-[#E6C27A] font-medium">
                        {getOrderByn(o).toFixed(2)} BYN
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}