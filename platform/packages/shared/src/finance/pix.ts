import { isValidCpf } from '../students/cpf';

export type PixKeyType = 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';

/** CNPJ checksum, including the alphanumeric format in use since July 2026. */
function isValidCnpj(value: string): boolean {
  if (!/^[A-Z0-9]{12}\d{2}$/.test(value) || /^(.)\1+$/.test(value)) return false;
  const digit = (base: string) => {
    let sum = 0;
    for (let i = base.length - 1, weight = 2; i >= 0; i--, weight = weight === 9 ? 2 : weight + 1) {
      sum += (base.charCodeAt(i) - 48) * weight;
    }
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  const first = digit(value.slice(0, 12));
  return value.endsWith(`${first}${digit(value.slice(0, 12) + first)}`);
}

/**
 * Turns what people type into the exact key the Central Bank expects. Throws a message meant for the user when
 * the key is invalid or could be read two ways: a wrong guess would send the money to someone else.
 */
export function parsePixKey(input: string): { type: PixKeyType; key: string } {
  const raw = input.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) && raw.length <= 77) {
    return { type: 'email', key: raw.toLowerCase() };
  }
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(raw)) {
    return { type: 'random', key: raw.toLowerCase() };
  }
  if (raw.startsWith('+')) {
    const phone = raw.replace(/[\s().-]/g, '');
    if (/^\+55[1-9]\d(9\d{8}|[2-5]\d{7})$/.test(phone)) return { type: 'phone', key: phone };
    throw new Error('Telefone inválido. Use DDD e número, por exemplo +55 11 91234-5678.');
  }

  const compact = raw.replace(/[\s()./-]/g, '').toUpperCase();
  if (compact.length === 14 && isValidCnpj(compact)) return { type: 'cnpj', key: compact };

  const isCpf = isValidCpf(compact) && /^\d{11}$/.test(compact);
  const isPhone = /^[1-9]\d(9\d{8}|[2-5]\d{7})$/.test(compact);
  const typedAsCpf = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(raw);
  const typedAsPhone = /^(\(\d{2}\)|\d{2}\s)\s?9?\s?\d{4}[\s-]?\d{4}$/.test(raw);
  if (isCpf && (typedAsCpf || !isPhone)) return { type: 'cpf', key: compact };
  if (isPhone && typedAsPhone) return { type: 'phone', key: `+55${compact}` };
  if (isPhone && !typedAsCpf) {
    // Bare digits: a mistyped CPF often looks like a phone number.
    throw new Error(
      'Esta chave pode ser CPF ou telefone. Digite o CPF com pontos (000.000.000-00) ou o telefone com +55.',
    );
  }
  throw new Error('Chave Pix inválida. Use CPF, CNPJ, e-mail, telefone com DDD ou chave aleatória.');
}

/** CRC-16/CCITT-FALSE, required as the last field of the code. */
function crc16(text: string): string {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

const plain = (value: string, max: number) =>
  value
    .normalize('NFD')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .slice(0, max)
    .trim();

/** Static "Pix Copia e Cola" code (BR Code): the payer's bank sends the money straight to the owner of the key. */
export function buildPixCode(input: {
  key: string;
  amount: number;
  merchantName: string;
  merchantCity?: string | null;
  reference: string;
}): string {
  if (!(input.amount > 0)) throw new Error('O valor do Pix precisa ser maior que zero.');
  const body = [
    field('00', '01'),
    field('26', field('00', 'br.gov.bcb.pix') + field('01', parsePixKey(input.key).key)),
    field('52', '0000'),
    field('53', '986'),
    field('54', input.amount.toFixed(2)),
    field('58', 'BR'),
    field('59', plain(input.merchantName, 25) || 'ACADEMIA'),
    field('60', plain(input.merchantCity || '', 15) || 'BRASIL'),
    field('62', field('05', input.reference.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')),
    '6304',
  ].join('');
  return body + crc16(body);
}
