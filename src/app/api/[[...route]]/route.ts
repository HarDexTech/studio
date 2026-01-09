import { createApiHandler } from '@genkit-ai/next';
import { ai } from '@/ai/genkit';
import { NextRequest } from 'next/server';

export const maxDuration = 60; // Set timeout to 60 seconds

export const bodyParser = {
  sizeLimit: '10mb',
};

const handler = createApiHandler({
  ai,
  // path: req.nextUrl.pathname.replace('/api', ''),
});


export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const DELETE = handler;
export const PATCH = handler;
export const HEAD = handler;
export const OPTIONS = handler;
