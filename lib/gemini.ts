export async function generateLuneaGeminiText(
  prompt: string,
  fallbackText: string
): Promise<string> {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process;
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
            maxOutputTokens: 900,
          },
        }),
      }
    );

    if (!response.ok) {
      return fallbackText;
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return typeof text === 'string' && text.trim() ? text.trim() : fallbackText;
  } catch {
    return fallbackText;
  }
}