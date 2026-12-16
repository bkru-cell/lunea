'use client';

import React, { useEffect, useState } from 'react';
import OnboardingFlow from '@/components/OnboardingFlow';
import TermsGateModal from '@/components/TermsGateModal';
import AppGuideModal from '@/components/AppGuideModal';
import BottomNav, { NavTab } from '@/components/BottomNav';
import TodayScreen from '@/components/screens/TodayScreen';
import RelationsScreen from '@/components/screens/RelationsScreen';
import TarotAstroScreen from '@/components/screens/TarotAstroScreen';
import CompanionScreen from '@/components/screens/CompanionScreen';
import ProfileScreen from '@/components/screens/ProfileScreen';
import AdminScreen from '@/components/screens/AdminScreen';
import PricingModal from '@/components/PricingModal';
import { UserMemory, UserProfile } from '@/types/lunea';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
        initData?: string;
        initDataUnsafe?: {
          start_param?: string;
        };
      };
    };
  }
}

export default function LuneaHomePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [memory, setMemory] = useState<UserMemory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<NavTab>('today');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (
      tabParam === 'today' ||
      tabParam === 'relations' ||
      tabParam === 'tarot' ||
      tabParam === 'companion' ||
      tabParam === 'profile'
    ) {
      setActiveTab(tabParam);
    }
  }, []);
  const [pricingOpen, setPricingOpen] = useState(false);

  useEffect(() => {
    if (pricingOpen && user?.id) {
      fetch('/api/events/paywall', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id }),
      }).catch(() => {});
    }
  }, [pricingOpen, user?.id]);
  const [adminOpen, setAdminOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [chatSeedPrompt, setChatSeedPrompt] = useState<string | null>(null);

  useEffect(() => {
    const initApp = async () => {
      try {
        const tg = window.Telegram?.WebApp;
        if (tg) {
          tg.ready();
          tg.expand();
        }

        const res = await fetch('/api/auth/telegram', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            initData: tg?.initData || '',
            startParam: tg?.initDataUnsafe?.start_param || null,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Ошибка загрузки профиля');

        setUser(data.user);
        setMemory(data.memory);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Ошибка инициализации');
      } finally {
        setLoading(false);
      }
    };

    initApp();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen lunea-stars-bg flex flex-col items-center justify-center px-6 text-center">
        <div className="w-12 h-12 rounded-full border-2 border-[#E6C27A]/30 border-t-[#E6C27A] animate-spin mb-4" />
        <p className="text-xs tracking-[0.25em] uppercase text-[#E6C27A]">
          LUNÉA AI
        </p>
        <p className="text-sm text-[#9DA3C2] mt-2">
          Настраиваем твоё пространство...
        </p>
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <p className="text-base text-[#D98A9C] font-medium">
          Не удалось подключиться к базе
        </p>
        <p className="text-xs text-[#9DA3C2] mt-2 max-w-xs">{error}</p>
      </div>
    );
  }

  if (!user.terms_accepted_at) {
    return <TermsGateModal user={user} onAccepted={setUser} />;
  }

  if (!user.onboarding_completed) {
    return (
      <OnboardingFlow
        user={user}
        onComplete={(updatedUser, updatedMemory) => {
          setUser(updatedUser);
          setMemory(updatedMemory);
          setGuideOpen(true);
        }}
      />
    );
  }

  const totalDeepReadings =
    user.free_deep_readings_left + user.paid_deep_readings_left;

  const openChatWithContext = (promptText: string) => {
    setChatSeedPrompt(promptText);
    setAdminOpen(false);
    setActiveTab('companion');
  };

  return (
    <div className="min-h-screen lunea-stars-bg pb-24">
      <header className="sticky top-0 z-20 bg-[#0B0D1E]/90 backdrop-blur-md border-b border-[#E6C27A]/10">
        <div className="max-w-md mx-auto px-4 py-3 flex items-center justify-between">
          <div>
            <span className="text-xs tracking-[0.25em] uppercase text-[#E6C27A] font-semibold">
              LUNÉA
            </span>
            <p className="text-[11px] text-[#9DA3C2]">
              {memory?.astro_summary?.sun || 'Твой лунный ритм'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPricingOpen(true)}
              className="h-8 px-3 rounded-full inline-flex items-center justify-center gap-1 bg-[#E6C27A]/10 border border-[#E6C27A]/30 text-[#E6C27A] text-[11px] font-medium leading-none whitespace-nowrap"
            >
              <span>
                {({
                  free: '🌅 Рассвет',
                  sos: '✨ Искра',
                  week: '🌌 Сумерки',
                  month: '🌕 Полнолуние',
                  year: '🌑 Затмение',
                } as Record<string, string>)[user.plan_code] || '🌅 Рассвет'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPricingOpen(true)}
              className="h-8 px-3 rounded-full inline-flex items-center justify-center bg-[#E6C27A]/10 border border-[#E6C27A]/30 text-[#E6C27A] text-[11px] font-medium leading-none whitespace-nowrap"
              title="Остаток глубоких разборов"
            >
              {(['week', 'month', 'year'].includes(user.plan_code) && Boolean(user.subscription_expires_at) && new Date(user.subscription_expires_at!).getTime() > Date.now())
                ? '∞'
                : `${totalDeepReadings} разб.`}
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminOpen(false);
                setActiveTab('profile');
              }}
              className={`w-9 h-9 rounded-full border flex items-center justify-center text-sm transition-colors ${
                activeTab === 'profile'
                  ? 'border-[#E6C27A] bg-[#E6C27A]/20 text-[#E6C27A]'
                  : 'border-white/15 bg-[#141833] text-[#F7F5F0]'
              }`}
              title="Профиль и тарифы"
            >
              👤
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 pt-5">
        {activeTab === 'today' && (
          <TodayScreen
            user={user}
            onGoToRelations={() => setActiveTab('relations')}
            onDiscussInChat={openChatWithContext}
          />
        )}

        {/* Держим Отношения, Таро/Астро и Чат смонтированными, чтобы фоновая загрузка не сбрасывалась */}
        <div className={activeTab === 'relations' ? 'block' : 'hidden'}>
          <RelationsScreen
            user={user}
            onUserUpdate={setUser}
            onOpenPaywall={() => setPricingOpen(true)}
            onDiscussInChat={openChatWithContext}
          />
        </div>

        <div className={activeTab === 'tarot' ? 'block' : 'hidden'}>
          <TarotAstroScreen
            user={user}
            memory={memory}
            onMemoryUpdate={setMemory}
            onUserUpdate={setUser}
            onOpenPaywall={() => setPricingOpen(true)}
            onDiscussInChat={openChatWithContext}
          />
        </div>

        <div className={activeTab === 'companion' ? 'block' : 'hidden'}>
          <CompanionScreen
            onOpenPaywall={() => setPricingOpen(true)}
            user={user}
            memory={memory}
            onMemoryUpdate={setMemory}
            onUserUpdate={setUser}
            initialPrompt={chatSeedPrompt}
            onInitialPromptConsumed={() => setChatSeedPrompt(null)}
          />
        </div>

        {activeTab === 'profile' && !adminOpen && (
          <ProfileScreen
            user={user}
            memory={memory}
            onUserUpdate={setUser}
            onMemoryUpdate={setMemory}
            onOpenPricing={() => setPricingOpen(true)}
            onOpenAdmin={() => setAdminOpen(true)}
          />
        )}

        {activeTab === 'profile' && adminOpen && (
          <AdminScreen onBack={() => setAdminOpen(false)} />
        )}
      </main>

      <AppGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      <PricingModal
        open={pricingOpen}
        onClose={() => setPricingOpen(false)}
        user={user}
        onPurchased={setUser}
      />

      <BottomNav
        activeTab={activeTab}
        onChange={(tab) => {
          setAdminOpen(false);
          setActiveTab(tab);
        }}
      />
    </div>
  );
}