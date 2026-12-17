import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { PaginationQuerySchema, createPaginatedResponseSchema } from './index';

describe('PaginationQuerySchema', () => {
  it('applies defaults when query params are omitted', () => {
    expect(PaginationQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: 20,
    });
  });

  it('coerces string query parameters into integers', () => {
    expect(PaginationQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it('rejects page < 1 and pageSize > 100', () => {
    expect(PaginationQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    expect(PaginationQuerySchema.safeParse({ pageSize: 101 }).success).toBe(false);
    expect(PaginationQuerySchema.safeParse({ pageSize: 0 }).success).toBe(false);
  });
});

describe('createPaginatedResponseSchema', () => {
  it('validates paginated data matching the item schema', () => {
    const ItemSchema = z.object({ id: z.string(), title: z.string() });
    const PaginatedItemsSchema = createPaginatedResponseSchema(ItemSchema);

    const parsed = PaginatedItemsSchema.parse({
      data: [{ id: '1', title: 'Item 1' }],
      pagination: {
        page: 1,
        pageSize: 20,
        totalItems: 1,
        totalPages: 1,
      },
    });

    expect(parsed.data).toHaveLength(1);
    expect(parsed.pagination.totalPages).toBe(1);
  });
});
