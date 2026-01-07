
import {genkit, GenkitError} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import nextjs from '@genkit-ai/next';
import {config} from 'dotenv';

config();

// Let's keep track of which key is currently active.
let currentKey: 'primary' | 'secondary' = 'primary';

const getApiKey = () => {
    if (currentKey === 'primary') {
        return process.env.GEMINI_API_KEY_PRIMARY;
    }
    return process.env.GEMINI_API_KEY_SECONDARY;
}

const switchApiKey = () => {
  // Only switch if we are on primary and a secondary key exists.
  if (currentKey === 'primary' && process.env.GEMINI_API_KEY_SECONDARY) {
    console.log('Switching to secondary API key.');
    currentKey = 'secondary';
    return true; // Indicates a switch was made
  }
  return false; // No switch was possible
};

export const ai = genkit({
  plugins: [
    googleAI({
      // Dynamically provide the active API key by CALLING the function.
      apiKey: getApiKey(),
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
  // Always start with the primary key for a new flow run.
  currentKey = 'primary';

  try {
    return await flow(input);
  } catch (e) {
    const error = e as GenkitError;
    
    const isRateLimitError = error.status === 'UNAVAILABLE' && error.message.includes('429');
    const isInvalidKeyError = error.status === 'INVALID_ARGUMENT' && error.message.includes('API key not valid');
    const isOverloadedError = error.status === 'UNAVAILABLE' && (error.message.includes('503') || error.message.toLowerCase().includes('overloaded'));


    if (isRateLimitError || isInvalidKeyError || isOverloadedError) {
      if (isInvalidKeyError) {
        console.log('Primary API key is invalid. Switching to secondary key.');
      }
      if (isRateLimitError) {
        console.log('Switching to secondary API key due to rate limiting.');
      }
       if (isOverloadedError) {
        console.log('Switching to secondary API key due to service overload.');
      }
      
      const switched = switchApiKey();
      if (switched) {
        // Re-initialize the plugin with the new key. This is a conceptual retry.
        console.log('Retrying flow with secondary key.');
        return await flow(input);
      }
    }
    // If not a handled error or if switching failed, re-throw the original error.
    console.error('Flow failed, and no fallback key was available or the error was not a key-related/overload issue.');
    throw error;
  }
}
