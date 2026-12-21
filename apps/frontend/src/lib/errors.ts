import type { ApiError } from './api';

export function apiError(error: unknown) {
  const response = (error as Partial<ApiError> | undefined)?.response;
  const message = response?.data?.message;
  return {
    status: response?.status,
    message: Array.isArray(message)
      ? message.join('；')
      : typeof message === 'string' && message
        ? message
        : '请求失败，请稍后重试',
    requestId: response?.headers?.['x-request-id'],
  };
}
export type RequestError = ReturnType<typeof apiError>;

export function unknownWrite(error: unknown) {
  const { status } = apiError(error);
  return !status || status >= 500 || status === 408;
}

export function commandHeaders() {
  return { 'Idempotency-Key': idempotencyKey() };
}

export function idempotencyKey() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}
