import type { NextFunction, Request, Response } from 'express';

/**
 * Prevent browsers and intermediary caches from retaining private API payloads.
 * Static Owner Console assets and public health endpoints are not affected.
 */
export function noStoreApiResponses(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  if (request.path.startsWith('/api/v1/')) {
    response.setHeader('Cache-Control', 'no-store, private');
  }
  next();
}
