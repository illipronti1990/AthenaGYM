/**
 * Normaliza erros técnicos de fetch/JSON/API em mensagens legíveis (pt-BR).
 */
export function humanizeErrorMessage(raw: unknown): string {
  const message =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'string'
        ? raw
        : 'Ocorreu um erro inesperado.';

  const lower = message.toLowerCase();

  if (
    lower.includes('unexpected end of json') ||
    lower.includes("failed to execute 'json'") ||
    lower.includes('is not valid json') ||
    lower.includes('unexpected token')
  ) {
    return 'Não foi possível processar a resposta do servidor. Tente novamente.';
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('network request failed')
  ) {
    return 'Falha de conexão. Verifique sua internet e tente novamente.';
  }

  if (
    lower.includes('missing required permission') ||
    lower.includes('"statuscode":403') ||
    /\(403\)/.test(message) ||
    lower.includes('forbidden')
  ) {
    return 'Você não tem permissão para esta ação.';
  }

  if (
    lower.includes('invalid or expired token') ||
    lower.includes('unauthorized') ||
    /\(401\)/.test(message)
  ) {
    return 'Sessão expirada. Faça login novamente.';
  }

  if (/\(404\)/.test(message) || lower.includes('not found')) {
    return 'Recurso não encontrado.';
  }

  if (/\(429\)/.test(message) || lower.includes('too many requests')) {
    return 'Muitas tentativas. Aguarde um momento e tente novamente.';
  }

  if (/\(5\d\d\)/.test(message)) {
    return 'Serviço temporariamente indisponível. Tente novamente em instantes.';
  }

  const nested = extractApiMessage(message);
  if (nested) return nested;

  // Strip noisy "path failed (status):" wrappers when body already has a message
  const stripped = message.replace(/^[^\s]+ failed \(\d+\):\s*/i, '').trim();
  if (stripped && stripped !== message) {
    const fromBody = extractApiMessage(stripped);
    if (fromBody) return fromBody;
    if (stripped.length < 180 && !stripped.startsWith('{')) return stripped;
  }

  if (message.length > 220) return `${message.slice(0, 200).trim()}…`;
  return message;
}

function extractApiMessage(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(trimmed) as {
      message?: unknown;
      error?: string;
      statusCode?: number;
    };
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return humanizeKnownApiCode(parsed.message, parsed.statusCode);
    }
    if (Array.isArray(parsed.message)) {
      const parts = parsed.message
        .map((m) => {
          if (typeof m === 'string') return m;
          if (m && typeof m === 'object' && 'message' in m) {
            return String((m as { message: unknown }).message);
          }
          return null;
        })
        .filter(Boolean);
      if (parts.length) return parts.join(' · ');
    }
    if (parsed.message && typeof parsed.message === 'object') {
      const inner = parsed.message as { message?: string };
      if (typeof inner.message === 'string') {
        return humanizeKnownApiCode(inner.message, parsed.statusCode);
      }
    }
    if (typeof parsed.error === 'string' && parsed.statusCode === 403) {
      return 'Você não tem permissão para esta ação.';
    }
  } catch {
    return null;
  }
  return null;
}

function humanizeKnownApiCode(message: string, statusCode?: number): string {
  const lower = message.toLowerCase();
  if (lower.includes('missing required permission') || statusCode === 403) {
    return 'Você não tem permissão para esta ação.';
  }
  if (lower.includes('invalid or expired token') || statusCode === 401) {
    return 'Sessão expirada. Faça login novamente.';
  }
  return message;
}
