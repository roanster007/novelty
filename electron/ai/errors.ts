export function normalizeAiError(error: unknown) {
  if (error instanceof Error && error.name === 'AbortError') return 'The response was stopped.'
  const statusCode =
    typeof error === 'object' && error !== null && 'statusCode' in error ? Number(error.statusCode) : undefined
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  if (statusCode === 401 || statusCode === 403 || /api key|authentication|unauthorized/.test(message)) {
    return 'The API key was rejected. Update it in model settings.'
  }
  if (statusCode === 429 || /rate limit|quota/.test(message)) {
    return 'The provider rate limit or quota was reached. Try again later.'
  }
  if (/fetch|network|connection|timed out|timeout/.test(message)) {
    return 'The model provider could not be reached. Check your connection and try again.'
  }
  return 'The model could not complete this request. Please try again.'
}
