import { noStoreApiResponses } from './no-store-api.middleware';

describe('noStoreApiResponses', () => {
  it('marks private API responses as non-cacheable', () => {
    const setHeader = jest.fn();
    const next = jest.fn();

    noStoreApiResponses({ path: '/api/v1/admin/users' } as any, { setHeader } as any, next);

    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store, private');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('does not change cache headers for public health endpoints or static assets', () => {
    const setHeader = jest.fn();
    const next = jest.fn();

    noStoreApiResponses({ path: '/health/ready' } as any, { setHeader } as any, next);
    noStoreApiResponses({ path: '/owner/app.js' } as any, { setHeader } as any, next);

    expect(setHeader).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(2);
  });
});
