import prisma from '../lib/prisma.js';
import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { z } from 'zod';

const router = Router({ mergeParams: true });

const cookLogSchema = z.object({
    rating: z.number().min(1).max(5),
    notes: z.string().trim().min(1).max(500).nullish(),
    photoUrl: z.url().nullish(),
});

router.post('/:id/logs', requireAuth, async (req, res) => {
    return res.status(200);
});

router.get('/:id/logs', async (req, res) => {
    return res.status(200);
});

export default router;
