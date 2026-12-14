import { NextRequest, NextResponse } from 'next/server';

const FALLBACK_ADMIN_IDS = [685230653];

function getAdminIds(): number[] {
  const fromEnv = (process.env.ADMIN_TELEGRAM_IDS || '')
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  return fromEnv.length > 0 ? fromEnv : FALLBACK_ADMIN_IDS;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function POST(req: NextRequest) {
  try {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return NextResponse.json({ error: 'Не настроен TELEGRAM_BOT_TOKEN' }, { status: 500 });
    }

    const formData = await req.formData();
    const message = String(formData.get('message') || '').trim();
    const telegramId = Number(formData.get('telegramId') || 0);
    const username = String(formData.get('username') || '').replace(/^@/, '').trim();
    const displayName = String(formData.get('displayName') || '').trim();

    if (!message) {
      return NextResponse.json({ error: 'Напиши текст обращения' }, { status: 400 });
    }
    if (!telegramId) {
      return NextResponse.json({ error: 'Не удалось определить Telegram ID' }, { status: 400 });
    }

    const files = formData
      .getAll('photos')
      .filter((item): item is File => item instanceof File && item.size > 0)
      .slice(0, 4);

    const userLink = username
      ? `<a href="https://t.me/${escapeHtml(username)}">@${escapeHtml(username)}</a>`
      : `<a href="tg://user?id=${telegramId}">${escapeHtml(displayName || 'Открыть профиль')}</a>`;

    const adminHeader = [
      `📩 <b>Новое обращение в поддержку LUNÉA</b>`,
      `👤 Пользователь: ${userLink}${displayName && username ? ` (${escapeHtml(displayName)})` : ''}`,
      `🆔 ID: <code>${telegramId}</code> · #uid_${telegramId}`,
      '',
      escapeHtml(message),
      '',
      `<i>↩️ Свайпни это сообщение, чтобы ответить пользователю прямо из бота.</i>`,
    ].join('\n');

    const adminIds = getAdminIds();

    for (const adminId of adminIds) {
      if (files.length === 0) {
        await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: adminId,
            text: adminHeader,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
        });
      } else if (files.length === 1) {
        const tgForm = new FormData();
        tgForm.append('chat_id', String(adminId));
        tgForm.append('photo', files[0], files[0].name || 'photo.jpg');
        tgForm.append('caption', adminHeader.slice(0, 1020));
        tgForm.append('parse_mode', 'HTML');

        await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
          method: 'POST',
          body: tgForm,
        });
      } else {
        const tgForm = new FormData();
        tgForm.append('chat_id', String(adminId));

        const media = files.map((file, idx) => {
          const attachName = `photo${idx}`;
          tgForm.append(attachName, file, file.name || `photo_${idx}.jpg`);
          return {
            type: 'photo',
            media: `attach://${attachName}`,
            ...(idx === 0
              ? { caption: adminHeader.slice(0, 1020), parse_mode: 'HTML' }
              : {}),
          };
        });

        tgForm.append('media', JSON.stringify(media));

        await fetch(`https://api.telegram.org/bot${botToken}/sendMediaGroup`, {
          method: 'POST',
          body: tgForm,
        });
      }
    }

    // Автоответ пользователю
    const userAutoReply = [
      '🌙 <b>Ваше обращение в техподдержку LUNÉA принято!</b>',
      '',
      'Техподдержка работает с <b>10:00 до 22:00 по МСК</b> и рассмотрит ваш запрос как можно скорее.',
      'Ожидайте ответ прямо здесь, в этом чате, в рабочее время ✨',
    ].join('\n');

    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: telegramId,
        text: userAutoReply,
        parse_mode: 'HTML',
      }),
    });

    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    console.error('Support API error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Ошибка отправки обращения' },
      { status: 500 }
    );
  }
}