
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import {nextjs} from '@genkit-ai/next';
import {config} from 'dotenv';

config();

const primaryApiKey = process.env.GEMINI_API_KEY_PRIMARY;
const secondaryApiKey = process.env.GEMINI_API_KEY_SECONDARY;

const apiKeys = [primaryApiKey, secondaryApiKey].filter(
  (k): k is string => !!k
);

if (apiKeys.length === 0) {
  console.warn(
    'Neither GEMINI_API_KEY_PRIMARY nor GEMINI_API_KEY_SECONDARY is set. AI features may not work.'
  );
}

export const ai = genkit({
  plugins: [
    nextjs(),
    googleAI({
      apiKey: apiKeys,
    }),
  ],
});
