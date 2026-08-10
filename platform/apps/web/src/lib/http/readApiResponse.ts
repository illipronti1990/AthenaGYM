import { humanizeErrorMessage } from '@movvo/ui';

/**
 * Lê o corpo de uma Response de forma segura e gera erros amigáveis.
 */
export async function readApiResponse<T>(res: Response, path = ''): Promise<T> {
  const text = await res.text();

  if (!res.ok) {
    throw new Error(formatHttpFailure(path, res.status, text));
  }

  if (res.status === 204 || !text.trim()) {
    return undefined as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Não foi possível processar a resposta do servidor. Tente novamente.');
  }
}

function formatHttpFailure(path: string, status: number, text: string): string {
  const fallback = path
    ? `${path} failed (${status}): ${text || 'sem detalhes'}`
    : `Request failed (${status}): ${text || 'sem detalhes'}`;
  return humanizeErrorMessage(fallback);
}
