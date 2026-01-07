
import {genkit, GenkitError} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import nextjs from '@genkit-ai/next';
import {config} from 'dotenv';

config();

export const ai = genkit({
  plugins: [
    googleAI({
      // Directly use the primary API key from the environment.
      apiKey: process.env.GEMINI_API_KEY_PRIMARY,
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
  
  // NOTE: The complex key-switching logic has been removed for now
  // to ensure basic functionality. The Genkit instance above will
  // use the primary key. If that key is invalid or exhausted,
  // the error will be thrown as expected without a fallback attempt.
  // This is to fix the "invalid header value" error.
  
  try {
    return await flow(input);
  } catch (e) {
    const error = e as GenkitError;
    console.error('Flow failed:', error.message);
    throw error;
  }
}
