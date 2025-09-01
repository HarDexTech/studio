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
  prompt: `You are an expert educator and a strict evaluator. Your task is to validate a student's answer to a question based *only* on the provided Study Document Content.

Study Document Content:
\`\`\`
{{{documentContent}}}
\`\`\`

Question:
"{{{question}}}"

User's Answer:
"{{{userAnswer}}}"

Instructions:
1.  **Analyze the Document**: Carefully read the "Study Document Content". This is the only source of truth.
2.  **Evaluate the Answer**: Compare the "User's Answer" to the information in the document. The user's answer must be directly supported by or be a literal match to the content in the document to be considered correct. Do not infer or accept answers that are merely "close" or "related" if they are not explicitly in the text.
3.  **Set 'isCorrect'**:
    *   Set to \`true\` if the answer is unequivocally correct according to the document.
    *   Set to \`false\` if the answer is incorrect, partially correct, or not found in the document.
4.  **Provide Feedback**:
    *   If correct, briefly confirm it and state the correct fact from the document.
    *   If incorrect, explain clearly and concisely why it is wrong, citing the correct information directly from the document.
    *   Keep feedback brief and to the point.

Your evaluation must be strict. Do not use external knowledge.`,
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
