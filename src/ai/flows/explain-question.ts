
'use server';
/**
 * @fileOverview A flow to provide a detailed explanation for a test question.
 *
 * - explainQuestion - Generates an explanation for a question and its correct answer.
 * - ExplainQuestionInput - The input type for the function.
 * - ExplainQuestionOutput - The return type for the function.
 */

import {primaryAI, secondaryAI, isRetryableError} from '@/ai/genkit';
import {z} from 'genkit';
import type {GenkitError} from 'genkit';

const ExplainQuestionInputSchema = z.object({
  documentContent: z
    .string()
    .describe('The text content of the study document.'),
  question: z.string().describe('The question that was asked.'),
  correctAnswer: z.string().describe('The correct answer to the question.'),
});
export type ExplainQuestionInput = z.infer<typeof ExplainQuestionInputSchema>;

const ExplainQuestionOutputSchema = z.object({
    explanation: z.string().describe("A detailed explanation of the question and why the provided answer is correct, based on the document content."),
});
export type ExplainQuestionOutput = z.infer<typeof ExplainQuestionOutputSchema>;

const explainQuestionPrompt = primaryAI.definePrompt({
    name: 'explainQuestionPrompt',
    input: {schema: ExplainQuestionInputSchema},
    output: {schema: ExplainQuestionOutputSchema},
    prompt: `You are a helpful study assistant. Your task is to provide a clear and detailed explanation for a test question, based *only* on the provided "Document Content".

Your explanation should break down the question, explain the underlying concept, and show where in the document the correct answer can be found.

Document Content:
\`\`\`
{{{documentContent}}}
\`\`\`

Question:
"{{{question}}}"

Correct Answer:
"{{{correctAnswer}}}"

Provide a detailed explanation now.
`,
    model: 'gemini-2.5-flash',
});

const explainQuestionFlow = primaryAI.defineFlow(
  {
    name: 'explainQuestionFlow',
    inputSchema: ExplainQuestionInputSchema,
    outputSchema: ExplainQuestionOutputSchema,
  },
  async (input) => {
    const {output} = await explainQuestionPrompt(input);
    return output!;
  }
);


export async function explainQuestion(input: ExplainQuestionInput): Promise<ExplainQuestionOutput> {
  try {
    console.log('Attempting flow with primary API key...');
    return await explainQuestionFlow(input);
  } catch (e) {
    const error = e as GenkitError;
    console.warn(`Flow failed with primary key: ${error.message}`);
    
    if (isRetryableError(error) && process.env.GEMINI_API_KEY_SECONDARY) {
      console.log('Switching to secondary API key...');
      try {
          const {output} = await secondaryAI.run(explainQuestionPrompt, input);
          return output!;
      } catch (e2) {
          const secondaryError = e2 as GenkitError;
          console.error(`Flow failed with secondary key as well: ${secondaryError.message}`);
          throw secondaryError;
      }
    } else {
      if (!process.env.GEMINI_API_KEY_SECONDARY) {
          console.error('Primary key failed and no secondary key is configured.');
      } else {
        console.error('Flow failed with unrecoverable error:', error.message);
      }
      throw error;
    }
  }
}
