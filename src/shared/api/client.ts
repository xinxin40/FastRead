import type { ApiResult } from '@shared/types/common'

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function unwrapResult<T>(promise: Promise<ApiResult<T>>): Promise<T> {
  const result = await promise
  if (!result.ok) {
    throw new ApiError(result.error.code, result.error.message)
  }
  return result.data
}

export function getApi() {
  return window.fastreadAPI
}
