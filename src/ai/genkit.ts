
import {genkit, GenkitError} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import nextjs from '@genkit-ai/next';
import {config} from 'dotenv';

config();

// Define two separate AI plugin instances, one for each key.
const primaryAI = googleAI({ apiKey: process.env.GEMINI_API_KEY_PRIMARY });
const secondaryAI = googleAI({ apiKey: process.env.GEMINI_API_KEY_SECONDARY });

export const ai = genkit({
  plugins: [
    // We only register the primary AI instance globally for Genkit's internal use.
    // The fallback logic will explicitly use the secondaryAI instance.
    primaryAI,
    nextjs({}),
  ],
  // The global model configuration.
  model: 'googleai/gemini-2.5-flash',
  // The global model configuration for streaming requests.
  streamModel: 'googleai/gemini-2.5-flash',
});


// A wrapper for flow execution that includes API key fallback logic.
export async function runFlow<I, O>(
  flow: (input: I, options?: {ai: typeof primaryAI}) => Promise<O>,
  input: I
): Promise<O> {
  try {
    // First, try with the primary API key.
    console.log('Attempting flow with primary API key...');
    return await flow(input, {ai: primaryAI});
  } catch (e) {
    const error = e as GenkitError;
    console.warn(`Flow failed with primary key: ${error.message}`);
    
    // Check for specific, recoverable errors to justify a retry.
    const isAuthError = error.status === 'INVALID_ARGUMENT'; // 400 Bad Request (Invalid Key)
    const isRateLimitError = error.status === 'RESOURCE_EXHAUSTED'; // 429 Rate Limit
    const isServiceUnavailable = error.status === 'UNAVAILABLE'; // 503 Service Unavailable

    if (isAuthError || isRateLimitError || isServiceUnavailable) {
        if (process.env.GEMINI_API_KEY_SECONDARY) {
            console.log('Switching to secondary API key...');
            try {
                // Retry the flow, explicitly passing the secondary AI instance.
                return await flow(input, {ai: secondaryAI});
            } catch (e2) {
                const secondaryError = e2 as GenkitError;
                console.error(`Flow failed with secondary key as well: ${secondaryError.message}`);
                throw secondaryError;
            }
        } else {
            console.error('Primary key failed and no secondary key is configured.');
            throw error;
        }
    } else {
      // For unrecoverable errors, we throw immediately.
      console.error('Flow failed with unrecoverable error:', error.message);
      throw error;
    }
  }
}

