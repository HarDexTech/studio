
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import {config} from 'dotenv';

config();

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.warn(
    'GEMINI_API_KEY is not set. AI features may not work.'
  );
}

export const ai = genkit({
  plugins: [
    googleAI({
      apiKey: apiKey,
      models: {
        'gemini-1.5-pro-latest': {
          model: 'gemini-1.5-pro-latest'
        },
      }
    }),
  ],
});
