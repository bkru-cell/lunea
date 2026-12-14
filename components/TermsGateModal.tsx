'use client';

import React, { useState } from 'react';
import { UserProfile } from '@/types/lunea';

interface TermsGateModalProps {
  user: UserProfile;
  onAccepted: (updatedUser: UserProfile) => void;
}

export default function TermsGateModal({ user, onAccepted }: TermsGateModalProps) {
  const [checked, setChecked] = useState(false);
  const [showFullText, setShowFullText] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleAccept = async () => {
    if (!checked || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/legal/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          telegramId: user.telegram_id,
          version: '1.1',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось сохранить согласие');
      }
      onAccepted(data.user);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Ошибка соединения');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen lunea-stars-bg flex flex-col items-center justify-center px-5 py-8 text-[#F7F5F0]">
      <div className="w-full max-w-md lunea-card rounded-3xl p-6 border border-[#E6C27A]/25 space-y-5">
        <div className="text-center space-y-1.5">
          <p className="text-[11px] tracking-[0.25em] uppercase text-[#E6C27A]">
            LUNÉA AI
          </p>
          <h1 className="text-xl font-semibold text-[#F7F5F0]">
            Перед началом работы
          </h1>
          <p className="text-xs text-[#9DA3C2] leading-relaxed">
            Чтобы открыть доступ к разборам и функциям приложения, ознакомься с публичной офертой и правилами конфиденциальности.
          </p>
        </div>

        <div className="space-y-2.5 text-xs text-[#D6DAE8] bg-[#0B0D1E]/70 rounded-2xl p-4 border border-white/10">
          <p>
            <span className="text-[#E6C27A] font-medium">🔒 Приватность скриншотов:</span>{' '}
            загруженные переписки и тексты используются только для формирования твоего разбора, не публикуются и не передаются третьим лицам в коммерческих целях.
          </p>
          <p>
            <span className="text-[#E6C27A] font-medium">🤖 ИИ-формат:</span>{' '}
            разборы, Таро и астрологические материалы создаются искусственным интеллектом, носят информационно-развлекательный характер и не заменяют психолога, врача или юриста.
          </p>
          <p>
            <span className="text-[#E6C27A] font-medium">⚖️ Возраст и доступ:</span>{' '}
            ты подтверждаешь, что тебе есть 18 лет, и принимаешь условия предоставления цифрового контента.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowFullText((v) => !v)}
          className="w-full text-center text-xs text-[#E6C27A] underline underline-offset-4"
        >
          {showFullText
            ? 'Скрыть полный текст оферты и политики'
            : 'Читать Публичную оферту и Политику конфиденциальности'}
        </button>

        {showFullText && (
          <div className="max-h-56 overflow-y-auto rounded-2xl bg-[#0B0D1E]/90 border border-white/10 p-3.5 text-[11px] text-[#9DA3C2] space-y-2.5 leading-relaxed">
            <p className="text-[#F7F5F0] font-semibold">
              Публичная оферта, Пользовательское соглашение и Политика конфиденциальности (ред. 1.1)
            </p>
            <p>
              <strong>1. Предмет оферты.</strong> Сервис LUNÉA AI предоставляет пользователю доступ к цифровому контенту и автоматизированным информационно-развлекательным материалам (ИИ-разборы текстов и скриншотов, Таро, астрология, чат-поддержка) внутри Telegram Mini App.
            </p>
            <p>
              <strong>2. Обработка загружаемого контента.</strong> Изображения (скриншоты переписок), тексты и данные профиля используются исключительно для генерации ответа пользователю. Администрация сервиса не публикует, не продаёт и не раскрывает загруженные материалы третьим лицам, за исключением технической передачи в API провайдеров ИИ, необходимой для обработки запроса.
            </p>
            <p>
              <strong>3. Ответственность пользователя.</strong> Пользователь подтверждает достижение 18-летнего возраста и гарантирует, что имеет право загружать предоставляемые тексты и изображения, не нарушая права и законные интересы третьих лиц.
            </p>
            <p>
              <strong>4. Ограничение ответственности.</strong> Все ответы, прогнозы и интерпретации генерируются автоматически, носят исключительно информационно-развлекательный характер, не являются медицинской, психологической, юридической или финансовой консультацией и не гарантируют достижения конкретных жизненных результатов.
            </p>
            <p>
              <strong>5. Порядок оплаты и конвертация.</strong> Оплата цифровых пакетов и подписок осуществляется через сторонние платёжные сервисы (Telegram Stars, Tribute и иные доступные способы). При оплате банковской картой через Tribute списание происходит в российских рублях (RUB); итоговая сумма в белорусских рублях (BYN) или иной валюте карты может отличаться от ориентировочной в интерфейсе из-за курса конвертации и комиссий банка-эмитента.
            </p>
            <p>
              <strong>6. Момент оказания услуги и возвраты.</strong> Услуга по предоставлению доступа к цифровому контенту считается оказанной в полном объёме в момент зачисления пакета разборов на аккаунт пользователя либо активации выбранного тарифа. В случае технического сбоя (оплата списана, но доступ не открылся) пользователь вправе обратиться в поддержку для начисления доступа или возврата средств в порядке, предусмотренном применимым законодательством.
            </p>
            <p>
              <strong>7. Фиксация согласия и реквизиты.</strong> Факт принятия настоящей оферты (дата, время, версия документа и технические метаданные сессии) сохраняется на сервере. Исполнитель: [Твоё ФИО], физическое лицо — плательщик налога на профессиональный доход (НПД, Республика Беларусь), УНП [Твой УНП]. Контакт поддержки: [@твой_контакт_поддержки].
            </p>
          </div>
        )}

        <label className="flex items-start gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-[#E6C27A] shrink-0"
          />
          <span className="text-xs text-[#D6DAE8] leading-snug">
            Я подтверждаю, что мне исполнилось 18 лет, и принимаю условия{' '}
            <span className="text-[#E6C27A]">Публичной оферты</span> и{' '}
            <span className="text-[#E6C27A]">Политики конфиденциальности</span>.
          </span>
        </label>

        {error && (
          <p className="text-xs text-rose-300 text-center">{error}</p>
        )}

        <button
          type="button"
          disabled={!checked || submitting}
          onClick={handleAccept}
          className={`w-full py-3.5 rounded-2xl text-sm font-semibold transition ${
            checked && !submitting
              ? 'bg-[#E6C27A] text-[#0B0D1E] active:scale-[0.99]'
              : 'bg-white/10 text-[#9DA3C2] cursor-not-allowed'
          }`}
        >
          {submitting ? 'Сохраняем...' : 'Принять и продолжить'}
        </button>
      </div>
    </div>
  );
}