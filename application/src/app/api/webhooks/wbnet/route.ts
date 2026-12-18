import { NextRequest } from 'next/server';
import { z } from 'zod';
import { verifyWbnetHmacSignature } from '@/features/supply-chain/supplyChainService';
import { prisma } from '@/lib/prisma';
import { ApiError, handleApiError, ok } from '@/lib/apiResponse';

const wbnetSchema = z.object({
  companyCode: z.string().default('USDA'),
  ticketNo: z.string().min(1),
  doNo: z.string().min(1),
  vehicleNo: z.string().min(1),
  grossWeightKg: z.union([z.string(), z.number()]),
  tareWeightKg: z.union([z.string(), z.number()]),
  netWeightKg: z.union([z.string(), z.number()]),
  weighedAt: z.string(),
  terminalId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const sig = req.headers.get('x-wbnet-signature');
    if (!verifyWbnetHmacSignature(rawBody, sig)) {
      throw new ApiError('UNAUTHORIZED', 'Invalid or missing X-WBNET-Signature HMAC', 401);
    }

    const body = wbnetSchema.parse(JSON.parse(rawBody));
    const saved = await prisma.weighbridgeTransaction.upsert({
      where: { ticketNo: body.ticketNo },
      update: {
        grossWeightKg: String(body.grossWeightKg),
        tareWeightKg: String(body.tareWeightKg),
        netWeightKg: String(body.netWeightKg),
        updatedBy: `WBNET:${body.terminalId}`,
      },
      create: {
        companyCode: body.companyCode,
        ticketNo: body.ticketNo,
        doNo: body.doNo,
        vehicleNo: body.vehicleNo,
        grossWeightKg: String(body.grossWeightKg),
        tareWeightKg: String(body.tareWeightKg),
        netWeightKg: String(body.netWeightKg),
        weighedAt: new Date(body.weighedAt),
        terminalId: body.terminalId,
        createdBy: `WBNET:${body.terminalId}`,
        updatedBy: `WBNET:${body.terminalId}`,
      },
    });
    return ok(saved, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
