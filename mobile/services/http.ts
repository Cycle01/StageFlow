import type { ApiErrorEnvelope } from '../types/api';

export class ApiError extends Error {
  constructor(readonly code: string, message: string, readonly details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function request<T>(path: string, personaId: string, options: RequestInit = {}, timeoutMs = 3000): Promise<T> {
  const url = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
  if (!url) throw new ApiError('missing_api_url', 'Configure the StageFlow API URL to go live.');
  const signal = new AbortController();
  const timeout = setTimeout(() => signal.abort(), timeoutMs);
  const headers = new Headers(options.headers);
  headers.set('X-Demo-Persona', personaId);
  // The native fetch implementation generates the multipart boundary for FormData.
  if (typeof options.body === 'string') headers.set('Content-Type', 'application/json');
  try {
    const response = await fetch(`${url}/api/v1${path}`, {
      ...options,
      signal: signal.signal,
      headers,
    });
    const json: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = (json as ApiErrorEnvelope | null)?.error;
      // MAP.md §5 envelope: retry_after_seconds and field sit on `error` itself, not under `details`.
      const details = error && { ...error.details, retry_after_seconds: error.retry_after_seconds, field: error.field };
      throw new ApiError(error?.code ?? 'request_failed', error?.message ?? 'Request failed. Please try again.', details);
    }
    if (json === null) throw new ApiError('invalid_response', 'StageFlow returned an invalid response.');
    return json as T;
  } catch (error) {
    if (signal.signal.aborted) throw new ApiError('timeout', 'Taking too long. Retry or tap a suggestion.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
