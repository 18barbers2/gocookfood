import { describe, it, expect, beforeEach } from 'vitest';
import prisma from '../src/lib/prisma.js';
import request from 'supertest';
import { app } from '../src/app.js';
import { createLog, createRecipe, loginAndGetAccessToken } from './helpers.js';

describe('POST /api/recipes/:id/logs/', () => {
    let token: string;
    let recipeId: number;

    beforeEach(async () => {
        token = await loginAndGetAccessToken();
        const recipe = await createRecipe(token);
        recipeId = recipe.body.id;
    });

    it('creates a cook log and returns 201', async () => {
        const rating = 3.5;
        const res = await createLog(token, recipeId, { rating });
        expect(res.status).toBe(201);

        const createdLog = await prisma.cookLog.findFirst({ where: { id: res.body.id } });
        expect(createdLog?.rating).toBe(rating);
    });
});
