import OpenAI from "openai";

const MAX_CHARS = 4000;

function getClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "OPENAI_API_KEY is not set. Add it to the environment to use speech.",
    );
  }
  return new OpenAI({ apiKey });
}

/** Returns mp3 bytes for spoken text (female voice: nova). */
export async function synthesizeSpeech(rawText: string): Promise<Buffer> {
  const text = rawText.trim();
  if (!text) {
    throw new Error("text is required");
  }
  if (text.length > MAX_CHARS) {
    throw new Error(`text must be at most ${MAX_CHARS} characters`);
  }

  const client = getClient();
  const response = await client.audio.speech.create({
    model: "tts-1",
    voice: "nova",
    input: text,
  });

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
