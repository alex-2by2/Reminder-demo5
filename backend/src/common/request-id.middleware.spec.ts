import type { NextFunction, Request, Response } from 'express';
import { requestIdMiddleware, RequestWithId } from './request-id.middleware';

describe('requestIdMiddleware', () => {
  it('assigns a unique server-generated ID and exposes it in the response header', () => {
    const request = { headers: { 'x-request-id': 'client-controlled-value' } } as unknown as Request;
    const headers: Record<string, string> = {};
    const response = {
      setHeader: jest.fn((name: string, value: string) => { headers[name] = value; }),
    } as unknown as Response;
    const next = jest.fn() as NextFunction;

    requestIdMiddleware(request, response, next);

    const requestId = (request as RequestWithId).requestId;
    expect(requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(headers['x-request-id']).toBe(requestId);
    expect(requestId).not.toBe('client-controlled-value');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('generates a different ID for each request', () => {
    const createRequest = () => {
      const request = {} as Request;
      const response = { setHeader: jest.fn() } as unknown as Response;
      requestIdMiddleware(request, response, jest.fn());
      return (request as RequestWithId).requestId;
    };

    expect(createRequest()).not.toBe(createRequest());
  });
});
