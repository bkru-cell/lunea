const GEMINI_FALLBACK_MODELS = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
];

let cachedGroqModels: string[] | null = null;

type GeminiPart = {
  text?: string;
  inlineData?: unknown;
  inline_data?: unknown;
};

type GeminiContent = {
  role?: string;
  parts?: GeminiPart[];
};

type GeminiPayload = {
  contents?: GeminiContent[];
  systemInstruction?: { parts?: GeminiPart[] };
  system_instruction?: { parts?: GeminiPart[] };
  generationConfig?: {
    temperature?: number;
    maxOutputTokens?: number;
    responseMimeType?: string;
  };
};

async function getGroqChatModels(groqKey: string): Promise<string[]> {
  if (cachedGroqModels && cachedGroqModels.length > 0) {
    return cachedGroqModels;
  }

  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${groqKey}` },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return ['llama-3.1-8b-instant'];
    }

    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    const allIds = (data.data ?? [])
      .map((m) => m.id ?? '')
      .filter(Boolean);

    // Убираем аудио, модерацию и эмбеддинги — оставляем только текстовые чат-модели
    const chatIds = allIds.filter(
      (id) => !/whisper|tts|guard|embed|playai|orpheus|distil/i.test(id)
    );

    // Приоритет более сильным моделям (70b / 120b / llama-4 / qwen / versatile)
    const score = (id: string) => {
      let s = 0;
      if (/llama-4|70b|120b|qwen/i.test(id)) s += 3;
      if (/versatile|instruct|maverick|scout/i.test(id)) s += 2;
      if (/instant|8b/i.test(id)) s += 1;
      return s;
    };

    chatIds.sort((a, b) => score(b) - score(a));

    cachedGroqModels = chatIds.length > 0 ? chatIds.slice(0, 4) : ['llama-3.1-8b-instant'];
    return cachedGroqModels;
  } catch {
    return ['llama-3.1-8b-instant'];
  }
}

async function callGroqFallback(init?: RequestInit): Promise<Response | null> {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey || typeof init?.body !== 'string') {
    return null;
  }

  let parsed: GeminiPayload;
  try {
    parsed = JSON.parse(init.body) as GeminiPayload;
  } catch {
    return null;
  }

  const hasImage = (parsed.contents ?? []).some((c) =>
    (c.parts ?? []).some((p) => Boolean(p.inlineData || p.inline_data))
  );
  if (hasImage) {
    return null;
  }

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];

  const sysParts =
    parsed.systemInstruction?.parts ?? parsed.system_instruction?.parts ?? [];
  const sysText = sysParts
    .map((p) => p.text ?? '')
    .join('\n')
    .trim();
  if (sysText) {
    messages.push({ role: 'system', content: sysText });
  }

  for (const item of parsed.contents ?? []) {
    const text = (item.parts ?? [])
      .map((p) => p.text ?? '')
      .join('\n')
      .trim();
    if (!text) continue;

    const role = item.role === 'model' ? 'assistant' : 'user';
    messages.push({ role, content: text });
  }

  if (messages.length === 0) {
    return null;
  }

  const wantsJson =
    parsed.generationConfig?.responseMimeType === 'application/json';

  const models = await getGroqChatModels(groqKey);

  for (const model of models) {
    const groqBody: Record<string, unknown> = {
      model,
      messages,
      temperature: parsed.generationConfig?.temperature ?? 0.7,
      max_tokens: Math.min(parsed.generationConfig?.maxOutputTokens ?? 4096, 8192),
    };

    if (wantsJson) {
      groqBody.response_format = { type: 'json_object' };
    }

    try {
      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify(groqBody),
        signal: AbortSignal.timeout(25000),
      });

      if (!groqRes.ok) {
        console.warn(`[Groq Fallback] ${model} HTTP ${groqRes.status}: ${await groqRes.text()}`);
        continue;
      }

      const groqData = (await groqRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      let text = groqData.choices?.[0]?.message?.content ?? '';
      if (wantsJson) {
        text = text.replace(/\\\\n/g, '\\n');
      } else {
        text = text.replace(/\\n/g, '\n');
      }
      if (!text) {
        continue;
      }

      console.info(`[Groq Fallback] Success via ${model}`);

      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text }] } }],
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    } catch (err) {
      console.warn(`[Groq Fallback] ${model} error:`, err);
    }
  }

  return null;
}

export async function fetchGeminiWithFallback(
  url: string,
  init?: RequestInit
): Promise<Response> {
  let lastRes: Response | null = null;
  let lastErr: unknown = null;

  for (const model of GEMINI_FALLBACK_MODELS) {
    const targetUrl = url.replace(
      /\/models\/[^:]+:generateContent/,
      `/models/${model}:generateContent`
    );

    try {
      const res = await fetch(targetUrl, {
        ...init,
        signal: AbortSignal.timeout(12000),
      });

      if (res.ok) {
        return res;
      }

      lastRes = res;
      console.warn(`[Gemini Fallback] ${model} returned HTTP ${res.status}`);

      if (res.status === 400 || res.status === 401 || res.status === 403) {
        break;
      }
    } catch (err) {
      lastErr = err;
      console.warn(`[Gemini Fallback] ${model} timeout/error, switching...`);
    }
  }

  const groqRes = await callGroqFallback(init);
  if (groqRes) {
    return groqRes;
  }

  if (lastRes) return lastRes;
  throw lastErr instanceof Error
    ? lastErr
    : new Error('All AI fallback models failed');
}