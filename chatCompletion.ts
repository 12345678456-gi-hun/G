import { callAIEndpoint } from './aiClient';

const ENDPOINT = '/api/ai/chat-completion';

function getFriendlyErrorMessage(rawError: string): string {
  if (
    rawError.includes('503') ||
    rawError.includes('UNAVAILABLE') ||
    rawError.includes('high demand') ||
    rawError.includes('overloaded') ||
    rawError.includes('temporarily busy')
  ) {
    return 'The AI service is temporarily busy due to high demand. Please try again in a few seconds.';
  }
  if (rawError.includes('429') || rawError.includes('quota') || rawError.includes('rate limit')) {
    return 'API rate limit reached. Please wait a moment before trying again.';
  }
  return rawError;
}

export async function getChatCompletion(
  provider: string,
  model: string,
  messages: object[],
  parameters: object = {}
) {
  return callAIEndpoint(ENDPOINT, {
    provider,
    model,
    messages,
    stream: false,
    parameters,
  });
}

export async function getStreamingChatCompletion(
  provider: string,
  model: string,
  messages: object[],
  onChunk: (chunk: any) => void,
  onComplete: () => void,
  onError: (error: Error) => void,
  parameters: object = {}
) {
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, model, messages, stream: true, parameters }),
    });

    if (!response.ok) {
      const data = await response.json();
      const rawError = data.error || `HTTP error: ${response.status}`;
      throw new Error(getFriendlyErrorMessage(rawError));
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('Response body is not readable');

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === 'chunk' && data.chunk) {
              onChunk(data.chunk);
            } else if (data.type === 'done') onComplete();
            else if (data.type === 'error') {
              console.error('API Route Error:', {
                error: data.error,
                details: data.details,
              });
              onError(new Error(getFriendlyErrorMessage(data.error)));
            }
          } catch {
            // Skip invalid JSON
          }
        }
      }
    }
  } catch (error) {
    console.error('Streaming error:', error);
    const msg = error instanceof Error ? getFriendlyErrorMessage(error.message) : 'Streaming error';
    onError(new Error(msg));
  }
}
