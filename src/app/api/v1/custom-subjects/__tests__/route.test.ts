import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const create = vi.fn();

vi.mock('@/modules/container', () => ({
  getServices: () => ({
    auth: { authenticate: async () => ({ userId: 'user-1', email: 'qa@test.com' }) },
    customSubject: { create, list: async () => [] },
  }),
}));

import { POST } from '../route';

function post(body: string): NextRequest {
  return new NextRequest('http://localhost/api/v1/custom-subjects', {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/json', cookie: 'pulso_session=token' },
  });
}

describe('POST /api/v1/custom-subjects', () => {
  beforeEach(() => create.mockReset());

  it('answers 400 for a body that is not JSON', async () => {
    const response = await POST(post('not json'), undefined);
    expect(response.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('creates the subject for a valid body', async () => {
    create.mockResolvedValue({ id: 'custom:1', name: 'Tema' });
    const response = await POST(
      post(JSON.stringify({ name: 'Tema', parentId: 'cm', weight: 3, incidence: 2 })),
      undefined,
    );
    expect(response.status).toBe(201);
    expect(create).toHaveBeenCalledWith('user-1', {
      name: 'Tema',
      parentId: 'cm',
      weight: 3,
      incidence: 2,
    });
  });
});
