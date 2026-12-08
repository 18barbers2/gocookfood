import prisma from '../lib/prisma.js';
import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router({ mergeParams: true });

router.post('/:id/logs', requireAuth, async (req, res) => {
    return res.status(200);
});

router.get('/:id/logs', async (req, res) => {
    return res.status(200);
});

export default router;
