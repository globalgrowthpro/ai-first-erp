import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const ALLOWED_MODEL_RE = /^[a-zA-Z0-9._-]+$/;

/**
 * Authenticated server-side proxy for Google Gemini API.
 * Keeps GEMINI_API_KEY strictly on the server (never bundled into client JS).
 */
export const generateGeminiReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      model?: string | undefined;
      prompt: string;
      systemPrompt?: string | undefined;
      temperature?: number | undefined;
      maxOutputTokens?: number | undefined;
    }) => {
      const prompt = String(input.prompt || "").trim();
      if (!prompt) throw new Error("Prompt is required");
      if (prompt.length > 20000) throw new Error("Prompt too long");
      const rawModel = String(input.model || "gemini-2.5-flash").trim();
      const model = ALLOWED_MODEL_RE.test(rawModel) ? rawModel : "gemini-2.5-flash";
      const temperature =
        typeof input.temperature === "number" && input.temperature >= 0 && input.temperature <= 2
          ? input.temperature
          : 0.3;
      const maxOutputTokens =
        typeof input.maxOutputTokens === "number" && input.maxOutputTokens > 0
          ? Math.min(2048, Math.floor(input.maxOutputTokens))
          : 600;
      return {
        model,
        prompt,
        systemPrompt: input.systemPrompt ? String(input.systemPrompt).slice(0, 12000) : undefined,
        temperature,
        maxOutputTokens,
      };
    }
  )
  .handler(async ({ data }) => {
    const apiKey = process.env["GEMINI_API_KEY"];
    if (!apiKey) {
      return { ok: false as const, text: "", error: "Server GEMINI_API_KEY is not configured" };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
      const body: Record<string, unknown> = {
        contents: [{ parts: [{ text: data.prompt }] }],
        generationConfig: {
          temperature: data.temperature,
          maxOutputTokens: data.maxOutputTokens,
        },
      };
      if (data.systemPrompt) {
        body["systemInstruction"] = { parts: [{ text: data.systemPrompt }] };
      }

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(data.model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          signal: controller.signal,
          body: JSON.stringify(body),
        }
      );

      if (!res.ok) {
        return { ok: false as const, text: "", error: `Gemini API HTTP ${res.status}` };
      }

      const json = (await res.json()) as any;
      const text = String(
        json?.candidates?.[0]?.content?.parts?.find((p: any) => typeof p?.text === "string")?.text || ""
      ).trim();

      return text
        ? { ok: true as const, text, error: undefined }
        : { ok: false as const, text: "", error: "Empty response from Gemini" };
    } catch (err: any) {
      return { ok: false as const, text: "", error: err?.message || "Gemini request failed" };
    } finally {
      clearTimeout(timeoutId);
    }
  });
