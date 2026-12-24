import { describe, it, expect, beforeEach } from 'vitest';
import prisma from '../src/lib/prisma.js';
import request from 'supertest';
import { app } from '../src/app.js';
import { createLog, createRecipe, loginAndGetAccessToken, validCookLog } from './helpers.js';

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

    it('only allows ratings with multiples of 0.5', async () => {
        const rating = 3.2;
        const res = await createLog(token, recipeId, { rating });
        expect(res.status).toBe(400);
    });

    it('only allows ratings between 0.5 and 5.0', async () => {
        const res = await createLog(token, recipeId, { rating: 6.5 });
        expect(res.status).toBe(400);

        const res2 = await createLog(token, recipeId, { rating: 0.0 });
        expect(res2.status).toBe(400);
    });

    it('returns 201 when rating is undefined', async () => {
        const res = await createLog(token, recipeId, { rating: undefined });
        expect(res.status).toBe(201);
    });

    it('returns 201 when notes is undefined', async () => {
        const res = await createLog(token, recipeId, { notes: undefined });
        expect(res.status).toBe(201);
    });

    it('returns 400 when notes is too long', async () => {
        const longNote = 'test'.repeat(500);
        const res = await createLog(token, recipeId, { notes: longNote });
        expect(res.status).toBe(400);
    });

    it('returns 401 with no token', async () => {
        const res = await request(app).post(`/api/recipes/${recipeId}/logs/`).send(validCookLog);
        expect(res.status).toBe(401);
    });

    it('ignores a userId in the req body', async () => {
        const res = await request(app)
            .post(`/api/recipes/${recipeId}/logs/`)
            .send({ ...validCookLog, userId: 99999 })
            .set('Authorization', `Bearer ${token}`);
        expect(res.body.userId).not.toBe(99999);
    });

    it('returns 400 for a non-numeric id', async () => {
        const res = await request(app)
            .post(`/api/recipes/abc/logs/`)
            .send(validCookLog)
            .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(400);
    });

    it('returns 404 for an invalid recipeId', async () => {
        const res = await request(app)
            .post(`/api/recipes/${99999}/logs/`)
            .send(validCookLog)
            .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(404);
    });
});
