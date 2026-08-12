import { getDatabase } from '@/db/client';
import { createErrorResponse, createSuccessResponse } from '@/lib/api-helpers';
import { createCatalogRepository } from '@/modules/catalog/catalog.repository';
import { createCatalogService } from '@/modules/catalog/catalog.service';

// Touches Postgres via postgres-js — must run on the Node.js runtime.
export const runtime = 'nodejs';

// Public endpoint (see PUBLIC_API_PATHS in src/lib/middleware.ts): returns the
// current published catalog as a nested tree.
export async function GET(): Promise<Response> {
  try {
    const service = createCatalogService(createCatalogRepository(getDatabase()));
    const tree = await service.getCatalogTree();
    return createSuccessResponse(tree);
  } catch (error) {
    console.error('GET /api/v1/catalog failed:', error);
    return createErrorResponse(500, 'internal_error');
  }
}
