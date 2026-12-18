import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
  } catch {
    return new Response('Unauthorized', { status: 401 });
  }

  const { id } = await context.params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const job = await prisma.backgroundJob.findUnique({ where: { id } });
      const payload = job
        ? {
            jobId: job.id,
            queue: job.queue,
            companyCode: job.companyCode,
            label: job.label,
            state: job.state,
            progress: job.progress,
            stage: job.stage,
            updatedAt: job.updatedAt.toISOString(),
          }
        : {
            jobId: id,
            state: 'failed',
            progress: 0,
            errorMessage: 'Job not found',
            updatedAt: new Date().toISOString(),
          };
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
