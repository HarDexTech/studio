'use server';

/**
 * @fileOverview A flow to validate user answers against the content of a study document.
 *
 * - validateUserAnswer - A function that handles the validation process.
 * - ValidateUserAnswerInput - The input type for the validateUserAnswer function.
 * - ValidateUserAnswerOutput - The return type for the validateUserAnswer function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const ValidateUserAnswerInputSchema = z.object({
  documentContent: z
    .string()
    .describe('The complete text content of the study document.'),
  question: z.string().describe('The question asked in the test.'),
  userAnswer: z.string().describe('The answer provided by the user.'),
});
export type ValidateUserAnswerInput = z.infer<typeof ValidateUserAnswerInputSchema>;

const ValidateUserAnswerOutputSchema = z.object({
  isCorrect: z.boolean().describe('Whether the user answer is correct or not.'),
  feedback: z.string().describe('Feedback on the user answer.'),
});
export type ValidateUserAnswerOutput = z.infer<typeof ValidateUserAnswerOutputSchema>;

export async function validateUserAnswer(input: ValidateUserAnswerInput): Promise<ValidateUserAnswerOutput> {
  return validateUserAnswerFlow(input);
}

const prompt = ai.definePrompt({
  name: 'validateUserAnswerPrompt',
  input: {schema: ValidateUserAnswerInputSchema},
  output: {schema: ValidateUserAnswerOutputSchema},
  prompt: `You are an expert educator. Your task is to validate a student's answer to a question based on the content of a study document.

Study Document Content: {{{documentContent}}}

Question: {{{question}}}

User Answer: {{{userAnswer}}}

Determine if the user's answer is correct based on the document content. The answer must be exactly the same as written on the document.
Provide feedback to the student, explaining why their answer is correct or incorrect. Be concise and helpful.
Set the 'isCorrect' field to true if the answer is correct, and false otherwise.
`,
});

const validateUserAnswerFlow = ai.defineFlow(
  {
    name: 'validateUserAnswerFlow',
    inputSchema: ValidateUserAnswerInputSchema,
    outputSchema: ValidateUserAnswerOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
