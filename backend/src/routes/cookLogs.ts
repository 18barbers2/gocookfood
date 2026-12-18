import prisma from '../lib/prisma.js';
import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { z } from 'zod';

const router = Router({ mergeParams: true });

const cookLogSchema = z.object({
    rating: z.number().min(0.5).max(5).multipleOf(0.5).nullish(),
    notes: z.string().trim().min(1).max(500).nullish(),
    photoUrl: z.url().nullish(),
});

const idSchema = z.coerce.number().int().positive();

router.post('/', requireAuth, async (req, res) => {
    if (!req.user) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const parsedId = idSchema.safeParse(req.params.id);

    if (!parsedId.success) {
        return res.status(400).json({ error: 'Invalid recipe id', details: parsedId.error.issues });
    }
    const parsed = cookLogSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid cook log', details: parsed.error.issues });
    }

    const { rating, notes, photoUrl } = parsed.data;

    try {
        const recipe = await prisma.recipe.findUnique({ where: { id: parsedId.data } });
        if (!recipe) {
            return res.status(404).json({ error: 'Recipe not found' });
        }

        const createdLog = await prisma.cookLog.create({
            data: {
                userId: req.user.id,
                recipeId: parsedId.data,
                rating: rating ?? null,
                notes: notes ?? null,
                photoUrl: photoUrl ?? null,
            },
            select: {
                id: true,
                userId: true,
                cookedAt: true,
            },
        });

        return res.status(201).json(createdLog);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Something went wrong' });
    }
});

router.get('/:id/logs', async (req, res) => {
    return res.status(200);
});

export default router;
