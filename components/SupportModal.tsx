'use client';

import React, { useState } from 'react';
import { UserProfile } from '@/types/lunea';

interface SupportModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
}

export default function SupportModal({ open, onClose, user }: SupportModalProps) {
  const [message, setMessage] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (!open) {
      setMessage('');
      setPhotos([]);
      setSent(false);
      setError('');
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    setPhotos((prev) => [...prev, ...selected].slice(0, 4));
    e.target.value = '';
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!message.trim() || sending) return;
    setSending(true);
    setError('');
    try {
      const tgUser = (
        window as unknown as {
          Telegram?: {
            WebApp?: {
              initDataUnsafe?: {
                user?: { username?: string };
              };
            };
          };
        }
      ).Telegram?.WebApp?.initDataUnsafe?.user;

      const formData = new FormData();
      formData.append('message', message.trim());
      formData.append('telegramId', String(user.telegram_id || ''));
      formData.append('username', String(tgUser?.username || (user as unknown as { username?: string }).username || ''));
      formData.append('displayName', String(user.display_name || ''));
      photos.forEach((file) => formData.append('photos', file));

      const res = await fetch('/api/support', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось отправить обращение');
      }
      setSent(true);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Ошибка отправки');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#141833] border border-[#E6C27A]/40 p-5 space-y-4 max-h-[90vh] overflow-y-auto overscroll-contain">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#E6C27A]">
              LUNÉA · ПОДДЕРЖКА
            </span>
            <h2 className="text-lg font-semibold text-[#F7F5F0] mt-0.5">
              Написать в техподдержку
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-2.5 py-1 rounded-lg bg-white/10 text-[#9DA3C2]"
          >
            Закрыть
          </button>
        </div>

        {sent ? (
          <div className="space-y-4 py-2">
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 space-y-1.5 text-center">
              <p className="text-sm font-semibold text-emerald-300">
                ✅ Обращение отправлено
              </p>
              <p className="text-xs text-[#D6DAE8] leading-relaxed">
                Техподдержка работает с <span className="text-[#E6C27A] font-medium">10:00 до 22:00 по МСК</span>. Мы получили ваш запрос и ответим прямо в чате с ботом в рабочее время.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-xl lunea-gold-btn text-sm font-semibold"
            >
              Понятно
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            <p className="text-xs text-[#9DA3C2] leading-relaxed">
              Опиши, что случилось (вопрос по оплате, ошибке или функции) — при необходимости прикрепи до 4 скриншотов.
            </p>

            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Например: оплатила тариф через Tribute, но доступ не открылся..."
              className="w-full rounded-2xl bg-[#0B0D1E]/90 border border-white/15 px-3.5 py-3 text-xs text-[#F7F5F0] placeholder:text-[#9DA3C2]/60 focus:outline-none focus:border-[#E6C27A]/60 resize-none"
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#9DA3C2]">
                  Скриншоты ({photos.length}/4)
                </span>
                {photos.length < 4 && (
                  <label className="text-xs text-[#E6C27A] font-medium cursor-pointer hover:underline">
                    + Прикрепить фото
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleFilesChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {photos.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {photos.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="relative rounded-xl overflow-hidden border border-white/15 bg-[#0B0D1E] aspect-square flex items-center justify-center p-1"
                    >
                      <span className="text-[10px] text-[#9DA3C2] text-center break-all line-clamp-2">
                        {file.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-[10px] text-white flex items-center justify-center"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div className="rounded-xl p-2.5 text-xs text-[#D98A9C] bg-[#D98A9C]/10 border border-[#D98A9C]/30">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={!message.trim() || sending}
              onClick={handleSubmit}
              className="w-full py-3 rounded-xl lunea-gold-btn text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              {sending ? 'Отправляем...' : 'Отправить обращение'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}