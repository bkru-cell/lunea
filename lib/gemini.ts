const GEMINI_FALLBACK_MODELS = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

  // Текстовая модель Groq не принимает картинки (например, разбор скриншотов)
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

  const groqBody: Record<string, unknown> = {
    model: 'llama-3.3-70b-versatile',
    messages,
    temperature: parsed.generationConfig?.temperature ?? 0.7,
    max_tokens: parsed.generationConfig?.maxOutputTokens ?? 4096,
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
    });

    if (!groqRes.ok) {
      console.warn(`[Groq Fallback] HTTP ${groqRes.status}: ${await groqRes.text()}`);
      return null;
    }

    const groqData = (await groqRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = groqData.choices?.[0]?.message?.content ?? '';
    if (!text) {
      return null;
    }

    console.info('[Groq Fallback] Success via llama-3.3-70b-versatile');

    // Возвращаем ответ в точном формате Gemini API
    const geminiShaped = {
      candidates: [
        {
          content: {
            parts: [{ text }],
          },
        },
      ],
    };

    return new Response(JSON.stringify(geminiShaped), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.warn('[Groq Fallback] Network error:', err);
    return null;
  }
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

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(targetUrl, init);
        if (res.ok) {
          return res;
        }

        lastRes = res;
        console.warn(
          `[Gemini Fallback] ${model} (attempt ${attempt + 1}) returned HTTP ${res.status}`
        );

        if (res.status === 400 || res.status === 401 || res.status === 403) {
          break;
        }

        if (res.status === 503 && attempt === 0) {
          await sleep(1000);
          continue;
        }

        break;
      } catch (err) {
        lastErr = err;
        console.warn(`[Gemini Fallback] ${model} network error, switching...`);
        break;
      }
    }
  }

  // Если Gemini недоступен — автоматически переключаемся на Groq
  const groqRes = await callGroqFallback(init);
  if (groqRes) {
    return groqRes;
  }

  if (lastRes) return lastRes;
  throw lastErr instanceof Error
    ? lastErr
    : new Error('All AI fallback models failed');
}