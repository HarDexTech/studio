'use server';
/**
 * @fileOverview Test generation flow from uploaded documents.
 *
 * - generateTestFromDocument - Generates a test based on the content of the uploaded document.
 * - GenerateTestFromDocumentInput - The input type for the generateTestFromDocument function.
 * - GenerateTestFromDocumentOutput - The return type for the generateTestFromDocument function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateTestFromDocumentInputSchema = z.object({
  documentDataUri: z
    .string()
    .describe(
      "The study document (PDF, Word, PPTX) as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
  questionType: z.enum(['multiple choice', 'fill-in-the-blank', 'theory', 'true or false', 'all']).describe('The type of questions for the generated test.'),
  numberOfQuestions: z.number().min(1).max(20).default(5).describe('The number of questions to generate.'),
  difficulty: z.enum(['easy', 'medium', 'hard']).describe('The difficulty level of the questions.'),
});
export type GenerateTestFromDocumentInput = z.infer<typeof GenerateTestFromDocumentInputSchema>;

const GenerateTestFromDocumentOutputSchema = z.object({
  testQuestions: z.array(z.string()).describe('An array of test questions generated from the document.'),
});
export type GenerateTestFromDocumentOutput = z.infer<typeof GenerateTestFromDocumentOutputSchema>;

export async function generateTestFromDocument(input: GenerateTestFromDocumentInput): Promise<GenerateTestFromDocumentOutput> {
  return generateTestFromDocumentFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateTestFromDocumentPrompt',
  input: {schema: GenerateTestFromDocumentInputSchema},
  output: {schema: GenerateTestFromDocumentOutputSchema},
  prompt: `You are a test generator that creates tests from uploaded documents.

You will generate {{numberOfQuestions}} {{questionType}} questions with {{difficulty}} difficulty based on the content of the uploaded document.

Make sure the answers are only correct only if the answer the user enters is also the same as the answer in the document

Document: {{media url=documentDataUri}}

Questions:`, 
});

const generateTestFromDocumentFlow = ai.defineFlow(
  {
    name: 'generateTestFromDocumentFlow',
    inputSchema: GenerateTestFromDocumentInputSchema,
    outputSchema: GenerateTestFromDocumentOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
