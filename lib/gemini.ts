export async function generateLuneaGeminiText(
  prompt: string,
  fallbackText: string
): Promise<string> {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  const apiKey = proc?.env?.GEMINI_API_KEY;
  if (!apiKey) {
    return fallbackText;
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.85,
            maxOutputTokens: 4096,
          },
        }),
      }
    );

    if (!response.ok) {
      return fallbackText;
    }

    const data = await response.json();
    const parts = Array.isArray(data?.candidates?.[0]?.content?.parts)
      ? data.candidates[0].content.parts
      : [];
    const text = parts
      .filter((p: any) => !p?.thought && typeof p?.text === 'string')
      .map((p: any) => p.text)
      .join('\n')
      .trim();

    return text || fallbackText;
  } catch {
    return fallbackText;
  }
}