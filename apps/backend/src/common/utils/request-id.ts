import { randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../types/authenticated-request.type';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function identifyRequest(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const supplied = req.headers['x-request-id'];
  req.requestId = typeof supplied === 'string' && UUID.test(supplied) ? supplied : randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  res.setHeader('Cache-Control', 'private, no-store');
  next();
}
