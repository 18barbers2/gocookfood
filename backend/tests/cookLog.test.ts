import { describe, it, expect } from 'vitest';
import prisma from '../src/lib/prisma.js';
import request from 'supertest';
import { app } from '../src/app.js';

describe('POST /api/recipes/:id/logs/', () => {
    it('returns 201 and creates a cookLog', async () => {});
});
