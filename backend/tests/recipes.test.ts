import { describe, it, expect } from 'vitest';
import prisma from '../src/lib/prisma.js';
import {
    validUser,
    loginAndGetAccessToken,
    validRecipe,
    createRecipe,
    getRecipe,
    getRecipes,
    loginAsOtherUser,
    deleteRecipe,
    patchRecipe,
} from './helpers.js';
import request from 'supertest';
import { app } from '../src/app.js';

describe('POST /api/recipes', () => {
    it('returns 201 when recipe is created', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token);
        expect(res.status).toBe(201);
        expect(await prisma.ingredient.count()).toBe(4);
    });

    it('sets the author to the logged in user', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token);
        expect(res.status).toBe(201);
        expect(res.body.author.username).toBe(validUser.username);
    });

    it('doesnt leak password hash in author', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token);
        expect(res.status).toBe(201);
        expect(res.body.author).not.toHaveProperty('passwordHash');
    });

    it('saves ingredients in order', async () => {
        const token = await loginAndGetAccessToken();
        await createRecipe(token);

        const recipe = await prisma.recipe.findFirst({
            where: { title: validRecipe.title },
            select: { ingredients: { orderBy: { ingredientOrder: 'asc' } } },
        });

        expect(recipe).not.toBeNull();
        expect(recipe!.ingredients.map((i) => i.name)).toEqual(
            validRecipe.ingredients.map((i) => i.name)
        );
    });

    it('returns 400 when title is too short', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, { title: 'ab' });
        expect(res.body.error).toBeDefined();
        expect(res.status).toBe(400);
    });

    it('returns 400 when title does not exist', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, { title: undefined });
        expect(res.body.error).toBeDefined();
        expect(res.status).toBe(400);
    });

    it('returns 401 when the token is invalid', async () => {
        await loginAndGetAccessToken();
        const res = await createRecipe('garbagetoken');
        expect(res.status).toBe(401);
    });

    it('returns 401 when the token is missing', async () => {
        await loginAndGetAccessToken();
        const res = await request(app).post('/api/recipes').send(validRecipe);
        expect(res.status).toBe(401);
    });

    it('returns 400 when the ingredients are empty', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, { ingredients: [] });
        expect(res.status).toBe(400);
    });

    it('returns 400 when the ingredients are missing', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, { ingredients: undefined });
        expect(res.status).toBe(400);
    });

    it('returns 400 when the ingredients are not an array', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, { ingredients: 'bacon' });
        expect(res.status).toBe(400);
    });

    it('ignores authorId in the request body and returns 201', async () => {
        const fakeUserId = 999;
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, { authorId: fakeUserId });
        expect(res.status).toBe(201);
        expect(res.body.author.username).toBe(validUser.username);
    });

    it('returns 201 with only required fields', async () => {
        const token = await loginAndGetAccessToken();
        const res = await request(app)
            .post('/api/recipes')
            .send({ title: 'bread', ingredients: [{ name: 'flour' }] })
            .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(201);
    });

    it('returns 400 when recipe title is all whitespace', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, { title: '      ' });
        expect(res.status).toBe(400);
    });

    it('returns 400 when recipe title is not a string', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, { title: 123123 });
        expect(res.status).toBe(400);
    });

    it('returns 400 when ingredient has no name', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, {
            ingredients: [
                {
                    quantity: '5',
                },
            ],
        });
        expect(res.status).toBe(400);
        expect(res.body.details[0].path).toEqual(['ingredients', 0, 'name']);
    });

    it("returns 400 when steps isn\'t an array", async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, { steps: 'this is a step as a string' });
        expect(res.status).toBe(400);
    });
});

describe('GET /api/recipes/:id', () => {
    it('returns 200 with recipe', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token);
        const recipeId = res.body.id;

        const valid = await getRecipe(recipeId);

        expect(valid.status).toBe(200);
        expect(valid.body.title).toBe(validRecipe.title);
    });

    it('returns 404 when no recipe exists', async () => {
        const token = await loginAndGetAccessToken();
        await createRecipe(token);
        const invalid = await getRecipe(123123);

        expect(invalid.status).toBe(404);
    });

    it('returns 400 when no id invalid', async () => {
        const token = await loginAndGetAccessToken();
        await createRecipe(token);
        const invalid = await request(app).get('/api/recipes/invalidId');

        expect(invalid.status).toBe(400);
    });

    it('returns ingredients in order', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token);
        const recipe = await request(app).get(`/api/recipes/${res.body.id}`);

        expect(recipe.status).toBe(200);
        expect(recipe.body.ingredients.map((i: { name: string }) => i.name)).toEqual(
            validRecipe.ingredients.map((i) => i.name)
        );
    });

    it("doesn't leak password hash", async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token);
        const recipe = await request(app).get(`/api/recipes/${res.body.id}`);

        expect(recipe.status).toBe(200);
        expect(recipe.body.author).not.toHaveProperty('passwordHash');
    });

    it('returns null for optional fields that were not provided', async () => {
        const token = await loginAndGetAccessToken();
        const res = await createRecipe(token, {
            description: undefined,
            imageUrl: undefined,
            ingredients: [{ name: 'flour' }],
        });

        const recipe = await request(app).get(`/api/recipes/${res.body.id}`);

        expect(recipe.status).toBe(200);
        expect(recipe.body.description).toBeNull();
        expect(recipe.body.ingredients[0].quantity).toBeNull();
        expect(recipe.body.ingredients[0].unit).toBeNull();
    });
});

describe('GET /api/recipes', () => {
    it('returns a list of recipes', async () => {
        const token = await loginAndGetAccessToken();
        await createRecipe(token);
        const res = await getRecipes();
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        expect(res.body).toHaveLength(1);
    });

    it('returns a list of recipes sorted by createdAt', async () => {
        const token = await loginAndGetAccessToken();
        await createRecipe(token, { title: 'Oldest Recipe' });
        await createRecipe(token, { title: 'Newest Recipe' });
        const res = await getRecipes();
        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(2);
        expect(res.body[0].title).toBe('Newest Recipe');
        expect(res.body[1].title).toBe('Oldest Recipe');
    });

    it("doesn't leak the password hash", async () => {
        const token = await loginAndGetAccessToken();
        await createRecipe(token);
        const res = await getRecipes();
        expect(res.status).toBe(200);
        expect(res.body[0].author).not.toHaveProperty('passwordHash');
    });

    it('returns recipes from all users', async () => {
        const token = await loginAndGetAccessToken();
        const token2 = await loginAsOtherUser();

        await createRecipe(token, { title: 'Recipe 1' });
        await createRecipe(token2, { title: 'Recipe 2' });

        const res = await getRecipes();

        expect(res.status).toBe(200);
        expect(res.body.length).toBe(2);
    });

    it('returns at most 20 recipes', async () => {
        const token = await loginAndGetAccessToken();

        for (let i = 0; i < 21; i++) {
            await createRecipe(token, { title: `Recipe ${i}` });
        }

        const res = await getRecipes();

        expect(res.status).toBe(200);
        expect(res.body.length).toBe(20);

        const res2 = await getRecipes(2);

        expect(res2.status).toBe(200);
        expect(res2.body.length).toBe(1);
    });

    it('returns 400 for an invalid page number', async () => {
        const res = await request(app).get('/api/recipes?page=abc');
        const res2 = await request(app).get('/api/recipes?page=0');

        expect(res.status).toBe(400);
        expect(res2.status).toBe(400);
    });
});

describe('DELETE /api/recipes/:id', () => {
    it('returns 204 when recipe is deleted', async () => {
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);
        const res = await deleteRecipe(token, createdRecipe.body.id);

        expect(res.status).toBe(204);
        expect((await getRecipe(createdRecipe.body.id)).status).toBe(404);
    });

    it('ingredients are deleted with recipe', async () => {
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);

        expect(await prisma.ingredient.count()).not.toBe(0);

        const res = await deleteRecipe(token, createdRecipe.body.id);

        expect(res.status).toBe(204);
        expect((await getRecipe(createdRecipe.body.id)).status).toBe(404);
        expect(await prisma.ingredient.count()).toBe(0);
    });

    it('returns 403 when another user tries to delete', async () => {
        const token = await loginAndGetAccessToken();
        const token2 = await loginAsOtherUser();

        const createdRecipe = await createRecipe(token, { title: 'Recipe 1' });

        const res = await deleteRecipe(token2, createdRecipe.body.id);

        expect(res.status).toBe(403);
        expect((await getRecipe(createdRecipe.body.id)).status).toBe(200);
    });

    it('returns 401 if no token is provided', async () => {
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);
        const res = await request(app).delete(`/api/recipes/${createdRecipe.body.id}`);

        expect(res.status).toBe(401);
    });

    it("returns 404 when the recipe doesn't exist", async () => {
        const token = await loginAndGetAccessToken();
        await createRecipe(token);
        const res = await deleteRecipe(token, 99999);

        expect(res.status).toBe(404);
    });

    it('returns 400 if invalid id', async () => {
        const token = await loginAndGetAccessToken();
        await createRecipe(token);
        const res = await request(app)
            .delete(`/api/recipes/abcd`)
            .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(400);
    });
});

describe('PATCH /api/recipes/:id', () => {
    it('returns 200 when recipe is updated', async () => {
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);

        const res = await patchRecipe(token, createdRecipe.body.id, { title: `Updated Recipe` });

        expect(res.status).toBe(200);
        expect(res.body.title).toBe('Updated Recipe');
    });

    it('returns 200 when recipe is updated multiple times', async () => {
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);

        const res1 = await patchRecipe(token, createdRecipe.body.id, { title: `Updated Recipe 1` });
        const res2 = await patchRecipe(token, createdRecipe.body.id, { title: `Updated Recipe 2` });

        expect(res1.status).toBe(200);
        expect(res2.status).toBe(200);
    });

    it('leaves other fields untouched when only the title changes', async () => {
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);

        const before = (await getRecipe(createdRecipe.body.id)).body;
        await patchRecipe(token, createdRecipe.body.id, { title: `Last Updated Recipe Name` });
        const after = (await getRecipe(createdRecipe.body.id)).body;

        expect(before.ingredients).toStrictEqual(after.ingredients);
        expect(before.steps).toStrictEqual(after.steps);
        expect(before.description).toStrictEqual(after.description);
    });

    it('updates ingredients when they are provided', async () => {
        const ingredients = [{ name: 'himalayan salt' }, { name: 'brazilian pepper' }];
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);
        const res = await patchRecipe(token, createdRecipe.body.id, {
            title: 'New Title ',
            ingredients,
        });

        expect(res.status).toBe(200);
        expect(res.body.ingredients).toHaveLength(2);
        expect(res.body.ingredients[0]?.name).toStrictEqual(ingredients[0]?.name);
        expect(res.body.ingredients[1]?.name).toStrictEqual(ingredients[1]?.name);
    });

    it('clears description when set to null', async () => {
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);
        const res = await patchRecipe(token, createdRecipe.body.id, {
            description: null,
        });

        expect(res.status).toBe(200);
        expect((await getRecipe(createdRecipe.body.id)).body.description).toBeNull();
    });

    it('returns 403 and recipe is not updated by unauthorized user', async () => {
        const newTitle = 'This recipe sucks! Im not the owner of this recipe';
        const token = await loginAndGetAccessToken();
        const token2 = await loginAsOtherUser();
        const createdRecipe = await createRecipe(token);

        const res = await patchRecipe(token2, createdRecipe.body.id, {
            title: newTitle,
        });

        expect(res.status).toBe(403);
        expect((await getRecipe(createdRecipe.body.id)).body.title).toBe(createdRecipe.body.title);
    });

    it('returns 401 when token is missing', async () => {
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);

        const res = await request(app)
            .patch(`/api/recipes/${createdRecipe.body.id}`)
            .send({ title: 'New Title' });

        expect(res.status).toBe(401);
        expect((await getRecipe(createdRecipe.body.id)).body.title).toBe(createdRecipe.body.title);
    });

    it('returns 404 when recipe is missing', async () => {
        const token = await loginAndGetAccessToken();
        await createRecipe(token);

        const res = await patchRecipe(token, 99999, { title: 'new title yaya' });

        expect(res.status).toBe(404);
    });

    it('returns 400 when recipe id is text', async () => {
        const token = await loginAndGetAccessToken();
        await createRecipe(token);

        const res = await request(app)
            .patch(`/api/recipes/abc`)
            .send({ title: 'New Title' })
            .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(400);
    });

    it('returns 400 when title update is too short', async () => {
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);

        const res = await patchRecipe(token, createdRecipe.body.id, { title: 'eg' });

        expect(res.status).toBe(400);
    });

    it('returns 400 when the body is empty', async () => {
        const token = await loginAndGetAccessToken();
        const createdRecipe = await createRecipe(token);

        const res = await patchRecipe(token, createdRecipe.body.id, {});

        expect(res.status).toBe(400);
    });
});
