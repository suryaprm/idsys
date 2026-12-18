import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { ZodError } from 'zod';
import { serializeBigInt } from './bigintJson';

export function ok<T>(data: T, status = 200, meta?: Record<string, unknown>) {
  return NextResponse.json(
    serializeBigInt({
      status: 'SUCCESS',
      data,
      ...(meta ? { meta } : {}),
    }),
    { status }
  );
}

export function fail(
  code: string,
  message: string,
  status = 400,
  details?: Record<string, string[]>
) {
  return NextResponse.json(
    {
      status: 'ERROR',
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        traceId: crypto.randomUUID(),
      },
    },
    { status }
  );
}

export function handleApiError(err: unknown) {
  if (err instanceof ZodError) {
    const details: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || '_root';
      details[key] = [...(details[key] ?? []), issue.message];
    }
    return fail('VALIDATION_ERROR', 'Invalid request payload', 422, details);
  }

  if (err instanceof ApiError) {
    return fail(err.code, err.message, err.status, err.details);
  }

  console.error('[API_ERROR]', err instanceof Error ? err.message : 'Unknown error');
  return fail('INTERNAL_ERROR', 'An unexpected server error occurred', 500);
}

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
    public readonly details?: Record<string, string[]>
  ) {
    super(message);
  }
}
