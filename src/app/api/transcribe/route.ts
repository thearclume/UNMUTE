import { NextResponse } from "next/server";

/**
 * Wispr Flow — Voice Interface API (REST, API-key auth).
 *
 * Official spec (https://api-docs.wisprflow.ai):
 *   POST https://platform-api.wisprflow.ai/api/v1/dash/api
 *   Authorization: Bearer <WISPR_API_KEY>
 *   Body: { audio: base64 16kHz WAV, language: ["en"], context: {...} }
 *   Response: { id, text, detected_language, total_time, generated_tokens }
 *
 * The API key never leaves the server. The client records audio, converts
 * it to 16 kHz mono WAV (see src/lib/audio.ts) and POSTs the base64 payload
 * here. We forward it to Wispr and return the transcribed text.
 */

const WISPR_REST_URL = "https://platform-api.wisprflow.ai/api/v1/dash/api";

// 6 minutes of 16 kHz 16-bit mono WAV ≈ 19.2 MB binary ≈ 25.6 MB base64.
const MAX_BASE64_LENGTH = 27_000_000;

function asString(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export async function POST(req: Request) {
  const apiKey = process.env.WISPR_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        code: "not_configured",
        error:
          "The voice service is not configured yet. Please type your answer — it is saved just the same.",
      },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, code: "bad_request", error: "Invalid request body." },
      { status: 400 }
    );
  }

  const audio = asString(body.audio).trim();
  if (!audio) {
    return NextResponse.json(
      { ok: false, code: "bad_request", error: "No audio was received." },
      { status: 400 }
    );
  }
  if (audio.length > MAX_BASE64_LENGTH) {
    return NextResponse.json(
      {
        ok: false,
        code: "too_long",
        error:
          "That recording is too long. Please record a shorter clip (up to 5 minutes) and speak the rest in another recording.",
      },
      { status: 413 }
    );
  }

  const context = (body.context ?? {}) as {
    dictionary_context?: unknown;
    textbox_contents?: { before_text?: unknown };
  };
  const language = Array.isArray(body.language)
    ? (body.language as unknown[]).filter((l) => typeof l === "string").slice(0, 3)
    : ["en"];

  let upstream: Response;
  try {
    upstream = await fetch(WISPR_REST_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        audio,
        language,
        context: {
          app: { name: "UNMUTE", type: "other" },
          dictionary_context: Array.isArray(context.dictionary_context)
            ? context.dictionary_context.slice(0, 25)
            : [],
          textbox_contents: {
            before_text: asString(context.textbox_contents?.before_text).slice(-400),
            after_text: "",
            selected_text: "",
          },
        },
      }),
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        code: "network_error",
        error:
          "We could not reach the voice service. Check the internet connection and try again — or type your answer.",
      },
      { status: 502 }
    );
  }

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    const friendly =
      upstream.status === 401 || upstream.status === 403
        ? "The voice service rejected its key. Ask your administrator to check the WISPR_API_KEY. You can type your answer now."
        : "The voice service had a problem with that recording. Please try again, or type your answer.";
    console.error(
      `[wispr] upstream error ${upstream.status}: ${detail.slice(0, 400)}`
    );
    return NextResponse.json(
      { ok: false, code: "upstream_error", error: friendly, detail: detail.slice(0, 300) },
      { status: 502 }
    );
  }

  const data = (await upstream.json().catch(() => null)) as {
    id?: string;
    text?: string;
    detected_language?: string;
    total_time?: number;
  } | null;

  if (!data || typeof data.text !== "string") {
    console.error(`[wispr] unexpected response shape: ${JSON.stringify(data)?.slice(0, 300)}`);
    return NextResponse.json(
      {
        ok: false,
        code: "upstream_error",
        error: "The voice service returned an unexpected result. Please try again.",
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    text: data.text,
    detected_language: data.detected_language ?? null,
    total_time_ms: data.total_time ?? null,
  });
}
