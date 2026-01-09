
import {genkit, GenkitError, type AIPlugin} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import nextjs from '@genkit-ai/next';
import {config} from 'dotenv';

config();

export const ai = genkit({
  plugins: [
    nextjs({}),
    googleAI(),
  ],
});

export const primaryAI = genkit({
  plugins: [
    nextjs({}),
    googleAI({ apiKey: process.env.GEMINI_API_KEY_PRIMARY }),
  ],
});

export const secondaryAI = genkit({
    plugins: [
      nextjs({}),
      googleAI({ apiKey: process.env.GEMINI_API_KEY_SECONDARY }),
    ],
});

export function isRetryableError(error: GenkitError): boolean {
    const isAuthError = error.status === 'INVALID_ARGUMENT'; // 400 Bad Request (Invalid Key)
    const isRateLimitError = error.status === 'RESOURCE_EXHAUSTED'; // 429 Rate Limit
    const isServiceUnavailable = error.status === 'UNAVAILABLE'; // 503 Service Unavailable
    return isAuthError || isRateLimitError || isServiceUnavailable;
}
