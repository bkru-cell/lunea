const GEMINI_FALLBACK_MODELS = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-pro-latest',
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

    // До 2 попыток на модель при временной перегрузке (503)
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
          return res;
        }

        if (res.status === 503 && attempt === 0) {
          await sleep(1500);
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

  if (lastRes) return lastRes;
  throw lastErr instanceof Error
    ? lastErr
    : new Error('All Gemini fallback models failed');
}