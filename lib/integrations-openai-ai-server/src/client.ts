import OpenAI from "openai";

const apiKey =
  process.env.AI_INTEGRATIONS_OPENAI_API_KEY ||
  process.env.OPENAI_API_KEY ||
  "dummy_openai_key_for_initialization";

const baseURL =
  process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ||
  process.env.OPENAI_BASE_URL ||
  "https://api.openai.com/v1";

export const openai = new OpenAI({
  apiKey,
  baseURL,
});
