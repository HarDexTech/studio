
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import nextjs from '@genkit-ai/next';
import {config} from 'dotenv';

config();

// Create a single array of API keys, filtering out any that are not set.
const apiKeys = [
  process.env.GEMINI_API_KEY_PRIMARY,
  process.env.GEMINI_API_KEY_SECONDARY,
].filter((key): key is string => !!key);


export const ai = genkit({
  plugins: [
    nextjs({}),
    // The googleAI plugin can accept an array of keys and will automatically
    // handle fallback if one key is rate-limited.
    googleAI({ apiKey: apiKeys }),
  ],
});
