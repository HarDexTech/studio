
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import {config} from 'dotenv';

config();

// The googleAI plugin expects a single API key string.
// The key is sourced from environment variables.
const primaryApiKey = process.env.GEMINI_API_KEY_PRIMARY;

if (!primaryApiKey) {
  console.warn(
    'GEMINI_API_KEY_PRIMARY is not set. AI features will not work.'
  );
}

export const ai = genkit({
  plugins: [
    // The googleAI plugin is initialized with a single API key.
    googleAI({apiKey: primaryApiKey}),
  ],
  enableTracingAndMetrics: true,
});
