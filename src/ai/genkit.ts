import {genkit, GenkitError} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import nextjs from '@genkit-ai/next';

let activeApiKey = process.env.GEMINI_API_KEY_PRIMARY || process.env.GEMINI_API_KEY;

const switchApiKey = () => {
    if (process.env.GEMINI_API_KEY_SECONDARY && activeApiKey !== process.env.GEMINI_API_KEY_SECONDARY) {
        console.log('Switching to secondary API key due to rate limiting.');
        activeApiKey = process.env.GEMINI_API_KEY_SECONDARY;
        return true;
    }
    return false;
};

export const ai = genkit({
  plugins: [
    googleAI({
      // Dynamically provide the active API key.
      apiKey: () => activeApiKey,
    }),
    nextjs({}),
  ],
  // The global model configuration.
  model: 'googleai/gemini-2.5-flash',
  // The global model configuration for streaming requests.
  streamModel: 'googleai/gemini-2.5-flash',
});


// A wrapper for flow execution that includes API key fallback logic.
export async function runFlow<I, O>(
  flow: (input: I) => Promise<O>,
  input: I
): Promise<O> {
  try {
    return await flow(input);
  } catch (e) {
    const error = e as GenkitError;
    // Check for rate limit error (429)
    if (error.status === 'UNAVAILABLE' && error.message.includes('429')) {
      const switched = switchApiKey();
      if (switched) {
        // Retry the flow with the new key
        return await flow(input);
      }
    }
    // If not a rate limit error or if switching failed, re-throw the original error.
    throw error;
  }
}
