import prisma from '../lib/prisma.js';
import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { z } from 'zod';

const router = Router();

const ingredientSchema = z.object({
    name: z.string().trim().min(1),
    quantity: z.string().trim().nullish(),
    unit: z.string().trim().nullish(),
});

const recipeFields = z.object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(500).nullish(),
    imageUrl: z.url().nullish(),
    steps: z.array(z.string().trim().min(1).max(200)).max(50),
    ingredients: z.array(ingredientSchema).min(1),
});

const createRecipeSchema = recipeFields.extend({
    steps: recipeFields.shape.steps.default([]),
});

const updateRecipeSchema = recipeFields.partial().refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
});

router.post('/', requireAuth, async (req, res) => {
    if (!req.user) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const parsed = createRecipeSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid recipe', details: parsed.error.issues });
    }

    const { title, description, imageUrl, steps, ingredients } = parsed.data;

    try {
        const created = await prisma.recipe.create({
            data: {
                title,
                description: description ?? null,
                imageUrl: imageUrl ?? null,
                authorId: req.user.id,
                steps: steps,
                ingredients: {
                    create: ingredients.map((ing, i) => ({
                        name: ing.name,
                        quantity: ing.quantity ?? null,
                        unit: ing.unit ?? null,
                        ingredientOrder: i,
                    })),
                },
            },
            select: {
                id: true,
                title: true,
                author: { select: { id: true, username: true } },
                createdAt: true,
            },
        });

        return res.status(201).json(created);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Something went wrong' });
    }
});

const idSchema = z.coerce.number().int().positive();

router.get('/:id', async (req, res) => {
    const parsed = idSchema.safeParse(req.params.id);

    if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid recipe id', details: parsed.error.issues });
    }

    try {
        const recipe = await prisma.recipe.findUnique({
            where: { id: parsed.data },
            select: {
                id: true,
                title: true,
                description: true,
                imageUrl: true,
                ingredients: { orderBy: { ingredientOrder: 'asc' } },
                author: {
                    select: {
                        id: true,
                        username: true,
                    },
                },
                steps: true,
                sourceUrl: true,
                createdAt: true,
            },
        });

        if (!recipe) {
            return res.status(404).json({ error: 'Recipe not found' });
        }

        return res.status(200).json(recipe);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Something went wrong' });
    }
});

const pageSchema = z.coerce.number().int().positive().default(1);
const PAGE_SIZE = 20;

router.get('/', async (req, res) => {
    const page = pageSchema.safeParse(req.query.page);

    if (!page.success) {
        return res.status(400).json({ error: 'Could not get recipes', details: page.error.issues });
    }

    try {
        const recipes = await prisma.recipe.findMany({
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            include: { author: { select: { id: true, username: true } } },
            take: PAGE_SIZE,
            skip: (page.data - 1) * PAGE_SIZE,
        });

        return res.status(200).json(recipes);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Something went wrong' });
    }
});

router.delete('/:id', requireAuth, async (req, res) => {
    const parsed = idSchema.safeParse(req.params.id);

    if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid recipe id', details: parsed.error.issues });
    }

    if (!req.user) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    try {
        const recipe = await prisma.recipe.findUnique({ where: { id: parsed.data } });

        if (!recipe) {
            return res.status(404).json({ error: 'Recipe not found' });
        }

        if (recipe.authorId !== req.user.id) {
            return res.status(403).json({ error: 'You can only delete your own recipes' });
        }

        await prisma.recipe.delete({ where: { id: recipe.id } });

        return res.sendStatus(204);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Something went wrong' });
    }
});

router.patch('/:id', requireAuth, async (req, res) => {
    const parsed = idSchema.safeParse(req.params.id);
    const recipeUpdate = updateRecipeSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid recipe id', details: parsed.error.issues });
    }

    if (!req.user) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!recipeUpdate.success) {
        return res
            .status(400)
            .json({ error: 'Updated data not valid', details: recipeUpdate.error.issues });
    }

    try {
        const recipe = await prisma.recipe.findUnique({ where: { id: parsed.data } });

        if (!recipe) {
            return res.status(404).json({ error: 'Recipe not found' });
        }

        if (recipe.authorId !== req.user.id) {
            return res.status(403).json({ error: 'You can only update your own recipes' });
        }

        const { ingredients, ...fields } = recipeUpdate.data;

        const updated = await prisma.recipe.update({
            where: { id: recipe.id },
            data: {
                ...fields,
                ...(ingredients && {
                    ingredients: {
                        deleteMany: {},
                        create: ingredients.map((ing, i) => ({
                            name: ing.name,
                            quantity: ing.quantity ?? null,
                            unit: ing.unit ?? null,
                            ingredientOrder: i,
                        })),
                    },
                }),
            },
            include: {
                author: { select: { id: true, username: true } },
                ingredients: { orderBy: { ingredientOrder: 'asc' } },
            },
        });

        return res.status(200).json(updated);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Something went wrong' });
    }
});

export default router;
