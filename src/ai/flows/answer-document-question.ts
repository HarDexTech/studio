
'use server';
/**
 * @fileOverview A flow to answer a user's question based on document content.
 *
 * - answerDocumentQuestion - Answers a question using the provided document.
 * - AnswerDocumentQuestionInput - The input type for the function.
 * - AnswerDocumentQuestionOutput - The return type for the function.
 */

import {primaryAI, secondaryAI, isRetryableError} from '@/ai/genkit';
import {z} from 'genkit';
import type {GenkitError} from 'genkit';

const AnswerDocumentQuestionInputSchema = z.object({
  documentContent: z
    .string()
    .describe('The text content of the study document.'),
  question: z.string().describe("The user's question about the document."),
});
export type AnswerDocumentQuestionInput = z.infer<typeof AnswerDocumentQuestionInputSchema>;

const AnswerDocumentQuestionOutputSchema = z.object({
    answer: z.string().describe("The AI's answer to the user's question."),
});
export type AnswerDocumentQuestionOutput = z.infer<typeof AnswerDocumentQuestionOutputSchema>;

const answerDocumentQuestionPrompt = primaryAI.definePrompt({
    name: 'answerDocumentQuestionPrompt',
    input: {schema: AnswerDocumentQuestionInputSchema},
    output: {schema: AnswerDocumentQuestionOutputSchema},
    prompt: `You are a helpful study assistant. Your task is to answer the user's question based *only* on the provided "Document Content". Do not use any external knowledge.

If the answer is not found in the document, you MUST state that clearly.

Document Content:
\`\`\`
{{{documentContent}}}
\`\`\`

User's Question:
"{{{question}}}"

Provide your answer now.
`,
    model: 'gemini-2.5-flash',
});

const answerDocumentQuestionFlow = primaryAI.defineFlow(
  {
    name: 'answerDocumentQuestionFlow',
    inputSchema: AnswerDocumentQuestionInputSchema,
    outputSchema: AnswerDocumentQuestionOutputSchema,
  },
  async (input) => {
    const {output} = await answerDocumentQuestionPrompt(input);
    return output!;
  }
);


export async function answerDocumentQuestion(input: AnswerDocumentQuestionInput): Promise<AnswerDocumentQuestionOutput> {
  try {
    console.log('Attempting flow with primary API key...');
    return await answerDocumentQuestionFlow(input);
  } catch (e) {
    const error = e as GenkitError;
    console.warn(`Flow failed with primary key: ${error.message}`);
    
    if (isRetryableError(error) && process.env.GEMINI_API_KEY_SECONDARY) {
      console.log('Switching to secondary API key...');
      try {
          // Manually run the prompt with the secondary AI instance
          const {output} = await secondaryAI.run(answerDocumentQuestionPrompt, input);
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
