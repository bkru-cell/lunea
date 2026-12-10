const GEMINI_FALLBACK_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
];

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
      const res = await fetch(targetUrl, init);
      if (res.ok) {
        return res;
      }

      lastRes = res;
      console.warn(
        `[Gemini Fallback] ${model} returned HTTP ${res.status}, switching to next model...`
      );

      // Если проблема в ключе/доступе (400/401/403), перебор моделей не поможет
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        return res;
      }
    } catch (err) {
      lastErr = err;
      console.warn(`[Gemini Fallback] ${model} network error, switching...`);
    }
  }

  if (lastRes) return lastRes;
  throw lastErr instanceof Error
    ? lastErr
    : new Error('All Gemini fallback models failed');
}