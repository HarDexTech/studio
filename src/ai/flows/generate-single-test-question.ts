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
  existingQuestions: z.array(z.string()).describe('An array of question texts that have already been generated in this test session to avoid duplicates.'),
});
export type GenerateSingleTestQuestionInput = z.infer<typeof GenerateSingleTestQuestionInputSchema>;

const MultipleChoiceSchema = z.object({
  type: z.literal('multiple choice').describe('The type of question, must be "multiple choice".'),
  question: z.string().describe('The multiple choice question text.'),
  choices: z.array(z.string()).min(4).max(4).describe('An array of exactly 4 possible answers.'),
  correctAnswer: z.string().describe('The correct answer from the choices.'),
});

const TrueFalseSchema = z.object({
  type: z.literal('true or false').describe('The type of question, must be "true or false".'),
  question: z.string().describe('The true or false statement.'),
  correctAnswer: z.boolean().describe('Whether the statement is true or false.'),
});

const FillInTheBlankSchema = z.object({
  type: z.literal('fill-in-the-blank').describe('The type of question, must be "fill-in-the-blank".'),
  question: z.string().describe('The sentence with a blank, represented as "____".'),
});

const TheorySchema = z.object({
  type: z.literal('theory').describe('The type of question, must be "theory".'),
  question: z.string().describe('The open-ended theory question.'),
});

const AllTypesSchema = z.object({
    type: z.enum(['multiple choice', 'fill-in-the-blank', 'theory', 'true or false']).describe('The type of question.'),
    question: z.string().describe('The question text.'),
    choices: z.array(z.string()).optional().describe('The possible answers for multiple choice.'),
    correctAnswer: z.union([z.string(), z.boolean()]).optional().describe('The correct answer.'),
});


const GenerateSingleTestQuestionOutputSchema = z.union([
    MultipleChoiceSchema,
    TrueFalseSchema,
    FillInTheBlankSchema,
    TheorySchema,
    AllTypesSchema
]);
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

**CRITICAL INSTRUCTIONS FOR RESPONSE FORMAT:**
- For **'multiple choice'**: You must provide the question text, an array of 4 choices, and the correct answer. The 'type' field MUST be 'multiple choice'. The correct answer MUST be one of the choices.
- For **'true or false'**: You must provide the question statement and the boolean correct answer. The 'type' field MUST be 'true or false'.
- For **'fill-in-the-blank'**: You must provide the question sentence containing a blank, like "____". The 'type' field MUST be 'fill-in-the-blank'.
- For **'theory'**: You must provide an open-ended question. The 'type' field MUST be 'theory'.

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
