'use server';
import { config } from 'dotenv';
config();

import '@/ai/flows/validate-user-answer.ts';
import '@/ai/flows/generate-test-from-document.ts';
import '@/ai/flows/generate-single-test-question.ts';
