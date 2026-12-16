'use client';

import React, { useEffect, useRef, useState } from 'react';
import { UserMemory, UserProfile } from '@/types/lunea';

interface CompanionScreenProps {
  user: UserProfile;
  memory: UserMemory | null;
  onMemoryUpdate: (m: UserMemory) => void;
  onUserUpdate?: (u: UserProfile) => void;
  initialPrompt?: string | null;
  onInitialPromptConsumed?: () => void;
  onOpenPaywall?: () => void;
}

interface AttachedPhoto {
  id: string;
  preview: string;
  mimeType: string;
  data: string;
}

async function compressImageFile(file: File): Promise<AttachedPhoto> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Не удалось загрузить изображение'));
      img.onload = () => {
        const maxSide = 1400;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          preview: dataUrl,
          mimeType: 'image/jpeg',
          data: base64,
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export default function CompanionScreen({
  user,
  memory,
  onMemoryUpdate,
  onUserUpdate,
  onOpenPaywall,
  initialPrompt,
  onInitialPromptConsumed,
}: CompanionScreenProps) {
  const name = user.display_name || user.first_name || 'подруга';
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Привет, ${name} 🌙 Я здесь рядом 24/7. Можем спокойно разобрать, что тревожит в отношениях, перепроверить твои догадки или просто поболтать по душам. О чём хочется поговорить сейчас?`,
    },
  ]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [attachedPhotos, setAttachedPhotos] = useState<AttachedPhoto[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // ignore
    }
  };
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const consumedRef = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/companion?userId=${encodeURIComponent(user.id)}`, {
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d?.messages) && d.messages.length > 0) {
          setMessages(d.messages);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHistoryLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [user.id]);

  const prevLenRef = useRef<number>(messages.length);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;

    const lastMsg = messages[messages.length - 1];
    const addedOneAssistant =
      !sending &&
      historyLoaded &&
      messages.length === prevLenRef.current + 1 &&
      lastMsg?.role === 'assistant';

    prevLenRef.current = messages.length;

    if (addedOneAssistant) {
      const lastEl = container.lastElementChild as HTMLElement | null;
      if (lastEl) {
        const containerRect = container.getBoundingClientRect();
        const elRect = lastEl.getBoundingClientRect();
        const targetTop =
          container.scrollTop + (elRect.top - containerRect.top) - 8;
        container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
        return;
      }
    }

    container.scrollTop = container.scrollHeight;
  }, [messages, sending, historyLoaded]);

  const handleSelectPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const slotsLeft = Math.max(0, 5 - attachedPhotos.length);
    const toProcess = files.slice(0, slotsLeft);
    const compressed: AttachedPhoto[] = [];
    for (const f of toProcess) {
      try {
        compressed.push(await compressImageFile(f));
      } catch {
        // пропускаем повреждённый файл
      }
    }
    if (compressed.length) {
      setAttachedPhotos((prev) => [...prev, ...compressed].slice(0, 5));
    }
  };

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    const photosToSend = attachedPhotos;
    if ((!clean && photosToSend.length === 0) || sending) return;

    const displayContent =
      photosToSend.length > 0
        ? `${clean ? `${clean}\n` : ''}[📷 Фото: ${photosToSend.length} шт.]`
        : clean;

    const userMsg: ChatMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: displayContent,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setAttachedPhotos([]);
    setSending(true);

    try {
      const res = await fetch('/api/companion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          user,
          memory,
          message: clean,
          images: photosToSend.map((p) => ({
            mimeType: p.mimeType,
            data: p.data,
          })),
        }),
      });
      let data: any = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (res.status === 402 || data?.limitReached) {
        onUserUpdate({ ...user, free_deep_readings_left: 0, paid_deep_readings_left: 0 });
        onOpenPaywall?.();
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content:
              data?.error ||
              'Для отправки фото нужен 1 разбор. Пополни баланс или оформи подписку ✨',
          },
        ]);
        return;
      }

      if (res.ok && data?.reply) {
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: 'assistant', content: data.reply },
        ]);
        if (data.memory) {
          onMemoryUpdate(data.memory);
        }
        if (data.user) {
          onUserUpdate?.(data.user);
        }
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content:
              data?.error ||
              'Связь на секунду прервалась — напиши ещё раз, я здесь 🌙',
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content:
            'Не удалось дождаться ответа от сервера. Попробуй отправить сообщение ещё раз 🌙',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (
      historyLoaded &&
      initialPrompt &&
      consumedRef.current !== initialPrompt
    ) {
      consumedRef.current = initialPrompt;
      onInitialPromptConsumed?.();
      sendMessage(initialPrompt);
    }
  }, [historyLoaded, initialPrompt]);

  return (
    <div className="space-y-3">
      <section className="lunea-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#F7F5F0]">
              Подружка 24/7
            </h2>
            <p className="text-[11px] text-[#9DA3C2]">
              Помнит твой контекст ·{' '}
              {Array.isArray(memory?.facts) ? memory?.facts?.length ?? 0 : 0}{' '}
              заметок в памяти
            </p>
          </div>
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#D98A9C]/15 text-[#D98A9C] border border-[#D98A9C]/30">
            Бережный диалог
          </span>
        </div>

        {/* Быстрые подсказки */}
        <div className="flex flex-wrap gap-1.5">
          {[
            'Снова накручиваю себя из-за молчания',
            'Помоги сформулировать границы мягко',
            'Не могу понять, что дальше',
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendMessage(prompt)}
              className="text-[11px] px-2.5 py-1 rounded-full bg-[#0B0D1E] border border-white/10 text-[#9DA3C2] hover:text-[#F7F5F0]"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Лента сообщений */}
        <div
          ref={listRef}
          className="space-y-2.5 max-h-96 overflow-y-auto pr-1"
        >
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line select-text ${
                m.role === 'user'
                  ? 'ml-8 bg-[#E6C27A]/20 border border-[#E6C27A]/40 text-[#F7F5F0]'
                  : 'mr-6 bg-[#0B0D1E]/90 border border-white/10 text-[#F7F5F0]'
              }`}
            >
              <div>{m.content}</div>
              {m.role === 'assistant' && (
                <div className="mt-2 pt-1.5 border-t border-white/5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleCopy(m.id, m.content)}
                    className="text-[11px] text-[#9DA3C2] hover:text-[#E6C27A] transition-colors flex items-center gap-1"
                  >
                    {copiedId === m.id ? '✓ Скопировано' : '📋 Скопировать'}
                  </button>
                </div>
              )}
            </div>
          ))}
          {sending && (
            <div className="mr-6 rounded-2xl px-3.5 py-2.5 text-xs text-[#9DA3C2] bg-[#0B0D1E]/70">
              LUNÉA печатает...
            </div>
          )}
        </div>

        {/* Поле ввода */}
        {attachedPhotos.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[10px] text-[#E6C27A]">
                <span>Прикреплено фото: {attachedPhotos.length}/5</span>
                <span>
                  {['week', 'month', 'year'].includes(user.plan_code) || user.is_admin
                    ? 'Безлимит по подписке'
                    : 'Стоимость отправки: 1 разбор'}
                </span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {attachedPhotos.map((p) => (
                  <div key={p.id} className="relative shrink-0">
                    <img
                      src={p.preview}
                      alt="preview"
                      className="w-12 h-12 rounded-xl object-cover border border-[#E6C27A]/35"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAttachedPhotos((prev) =>
                          prev.filter((item) => item.id !== p.id)
                        )
                      }
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#0B0D1E] border border-white/20 text-[10px] text-[#F7F5F0] flex items-center justify-center"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex gap-2 pt-1 items-center"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleSelectPhotos}
              className="hidden"
            />
            <button
              type="button"
              disabled={sending || attachedPhotos.length >= 5}
              onClick={() => fileInputRef.current?.click()}
              title="Прикрепить до 5 фото (1 разбор)"
              className="w-10 h-10 rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/25 text-sm text-[#E6C27A] flex items-center justify-center shrink-0 disabled:opacity-40"
            >
              📎
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                attachedPhotos.length > 0
                  ? 'Задай вопрос по фото...'
                  : 'Напиши, что у тебя на душе...'
              }
              className="flex-1 min-w-0 rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/25 px-3.5 py-2.5 text-xs text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A]"
            />
            <button
              type="submit"
              disabled={sending || (!input.trim() && attachedPhotos.length === 0)}
              className="px-4 py-2.5 rounded-xl lunea-gold-btn text-xs disabled:opacity-40 shrink-0"
            >
              {attachedPhotos.length > 0 ? 'Разбор' : 'Отправить'}
            </button>
          </form>
      </section>
    </div>
  );
}