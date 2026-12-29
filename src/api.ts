export class RequestError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

// Only show messages chosen by the client, including for non-JSON proxy failures.
export async function request<T>(path: string, body?: object, errors: Record<number, string> = {}): Promise<T> {
  try {
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    })
    if (!response.ok) {
      throw new RequestError(response.status, errors[response.status] ??
        'The service is temporarily unavailable. Please try again.')
    }
    return await response.json()
  } catch (error) {
    if (error instanceof RequestError) throw error
    throw new RequestError(0, 'Couldn’t reach PaperTrail. Check your connection and try again.')
  }
}
