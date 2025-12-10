import {genkit, type GenkitErrorCode} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import next from '@genkit-ai/next';

class HttpError extends Error {
  constructor(
    message: string,
    public code: GenkitErrorCode,
    public status?: number
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const ai = genkit({
  plugins: [
    googleAI(),
    next({
      // The Next.js plugin is in charge of handling API requests.
      // We are telling it to throw an error in case of a problem,
      // instead of silently logging it.
      errorHandler: (err) => {
        if (err instanceof HttpError) {
          throw err;
        } else {
          // This should not happen, but is here as a fallback.
          throw new HttpError(err.message, 'internal', 500);
        }
      },
    }),
  ],
  // The global model configuration.
  model: 'googleai/gemini-2.5-flash',
  // The global model configuration for streaming requests.
  streamModel: 'googleai/gemini-2.5-flash',
});
