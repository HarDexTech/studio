'use server';
/**
 * @fileOverview A flow to generate a single test question.
 *
 * - generateSingleTestQuestion - Generates one test question based on document content and settings.
 * - GenerateSingleTestQuestionInput - The input type for the function.
 * - GenerateSingleTestQuestionOutput - The return type for the function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateSingleTestQuestionInputSchema = z.object({
  documentContent: z
    .string()
    .describe('The text content of the study document.'),
  questionType: z.enum(['multiple choice', 'fill-in-the-blank', 'theory', 'true or false', 'all']).describe('The type of question for the generated test.'),
  difficulty: z.enum(['easy', 'medium', 'hard']).describe('The difficulty level of the question.'),
  questionSource: z.enum(['strict', 'formed']).describe('The source of the question.'),
  existingQuestions: z.array(z.string()).describe('An array of questions that have already been generated in this test session to avoid duplicates.'),
});
export type GenerateSingleTestQuestionInput = z.infer<typeof GenerateSingleTestQuestionInputSchema>;

const GenerateSingleTestQuestionOutputSchema = z.object({
  question: z.string().describe('The single test question generated.'),
});
export type GenerateSingleTestQuestionOutput = z.infer<typeof GenerateSingleTestQuestionOutputSchema>;

export async function generateSingleTestQuestion(input: GenerateSingleTestQuestionInput): Promise<GenerateSingleTestQuestionOutput> {
  return generateSingleTestQuestionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateSingleTestQuestionPrompt',
  input: {schema: GenerateSingleTestQuestionInputSchema.extend({ isStrict: z.boolean(), isAllTypes: z.boolean() })},
  output: {schema: GenerateSingleTestQuestionOutputSchema},
  prompt: `You are an expert test generator that creates one high-quality test question from an uploaded document.

Your main instruction is to generate a single question of the type specified in 'questionType'.
{{#if isAllTypes}}
The 'questionType' is 'all', so you must randomly choose one type from the following list for the question you will generate: "multiple choice", "fill-in-the-blank", "theory", or "true or false".
{{else}}
You MUST generate a '{{questionType}}' question.
{{/if}}

The question must have a genuine '{{difficulty}}' difficulty level.
- 'easy' questions should be straightforward recall from the text.
- 'medium' questions should require some interpretation or connection of ideas from different parts of the document.
- 'hard' questions should require deep conceptual understanding, synthesis of multiple complex points, or application of knowledge in a new context.

Your instructions for question generation source are as follows:
{{#if isStrict}}
The question and its answer must be taken *strictly* and *literally* from the text. The wording should be as close as possible to the source document.
{{else}}
The question should be *formed from* the document's content, allowing for rephrasing, synthesis, and conceptual understanding questions related to the topics. You can create scenarios or examples that test the application of the document's concepts.
{{/if}}

You MUST NOT generate a question that is already present in the "Existing Questions" list. Generate a new, unique question.

Existing Questions:
{{#each existingQuestions}}
- {{{this}}}
{{/each}}

Document Content:
\`\`\`
{{{documentContent}}}
\`\`\`

Generate one unique question now.
`,
});

const generateSingleTestQuestionFlow = ai.defineFlow(
  {
    name: 'generateSingleTestQuestionFlow',
    inputSchema: GenerateSingleTestQuestionInputSchema,
    outputSchema: GenerateSingleTestQuestionOutputSchema,
  },
  async input => {
    const isStrict = input.questionSource === 'strict';
    const isAllTypes = input.questionType === 'all';
    const {output} = await prompt({...input, isStrict, isAllTypes});
    return output!;
  }
);
