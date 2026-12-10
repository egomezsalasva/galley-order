import { requireSessionApi } from "@/lib/auth/session";
import { synthesizeSpeech } from "@/lib/openai-tts";

export async function POST(request: Request) {
  const unauthorized = await requireSessionApi();
  if (unauthorized) return unauthorized;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const record =
    body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const text = typeof record?.text === "string" ? record.text : "";

  try {
    const audio = await synthesizeSpeech(text);
    return new Response(new Uint8Array(audio), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to synthesize speech";
    const status = message.includes("OPENAI_API_KEY")
      ? 503
      : message.includes("required") || message.includes("at most")
        ? 400
        : 500;
    return Response.json({ error: message }, { status });
  }
}
