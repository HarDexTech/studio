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
      "The study document (PDF, Word, PPTX) as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'"
    ),
  questionType: z.enum(['multiple choice', 'fill-in-the-blank', 'theory', 'true or false', 'all']).describe('The type of questions for the generated test.'),
  numberOfQuestions: z.number().min(1).max(20).default(5).describe('The number of questions to generate.'),
  difficulty: z.enum(['easy', 'medium', 'hard']).describe('The difficulty level of the questions.'),
  questionSource: z.enum(['strict', 'formed']).describe('The source of the questions.'),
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
  input: {schema: GenerateTestFromDocumentInputSchema.extend({ isStrict: z.boolean() })},
  output: {schema: GenerateTestFromDocumentOutputSchema},
  prompt: `You are an expert test generator that creates high-quality tests from uploaded documents.

You will generate {{numberOfQuestions}} {{questionType}} questions with a genuine {{difficulty}} difficulty level based on the content of the uploaded document.
- 'easy' questions should be straightforward recall from the text.
- 'medium' questions should require some interpretation or connection of ideas from different parts of the document.
- 'hard' questions should require deep conceptual understanding, synthesis of multiple complex points, or application of knowledge in a new context.

Your instructions for question generation source are as follows:
{{#if isStrict}}
The questions and their answers must be taken *strictly* and *literally* from the text. The wording should be as close as possible to the source document.
{{else}}
The questions should be *formed from* the document's content, allowing for rephrasing, synthesis, and conceptual understanding questions related to the topics. You can create scenarios or examples that test the application of the document's concepts.
{{/if}}

Make sure the answers are only correct if the answer the user enters is also the same as the answer in the document.

Document: {{media url=documentDataUri}}

Generate the questions now.`,
});

const generateTestFromDocumentFlow = ai.defineFlow(
  {
    name: 'generateTestFromDocumentFlow',
    inputSchema: GenerateTestFromDocumentInputSchema,
    outputSchema: GenerateTestFromDocumentOutputSchema,
  },
  async input => {
    const isStrict = input.questionSource === 'strict';
    const {output} = await prompt({...input, isStrict});
    return output!;
  }
);
