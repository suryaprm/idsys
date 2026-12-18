import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '../lib/prisma';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });

const worker = new Worker(
  'idsys-batch',
  async (job) => {
    const { backgroundJobId } = job.data as { backgroundJobId?: string };
    if (backgroundJobId) {
      await prisma.backgroundJob.update({
        where: { id: backgroundJobId },
        data: { state: 'completed', progress: 100, stage: 'Processed by BullMQ worker' },
      });
    }
    return { ok: true };
  },
  { connection }
);

worker.on('completed', (job) => {
  console.log(`[Worker] Completed job ${job.id}`);
});

worker.on('failed', (job, err) => {
  console.error(`[Worker] Failed job ${job?.id}:`, err.message);
});

console.log('[IDSYS Worker] Listening on queue idsys-batch...');
