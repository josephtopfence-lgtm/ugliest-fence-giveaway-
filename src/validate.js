const NAME_PART = /^[\p{L}][\p{L}'’.-]*$/u;

export function validateName(raw) {
  const name = String(raw || '').trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 80) return null;
  const parts = name.split(' ');
  if (parts.length < 2) return null;
  if (!parts.every((part) => NAME_PART.test(part) && part.length <= 40)) return null;
  return name;
}

export function normalizeEmail(raw) {
  const email = String(raw || '').trim().toLowerCase();
  if (email.length < 6 || email.length > 254) return null;
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) return null;
  if (email.includes('..')) return null;
  return email;
}

export function normalizePhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  if (digits.length !== 10) return null;
  if (digits[0] === '0' || digits[0] === '1') return null;
  if (digits[3] === '0' || digits[3] === '1') return null;
  if (/^(\d)\1{9}$/.test(digits)) return null;
  return digits;
}

export function formatPhone(digits) {
  const value = String(digits || '');
  if (!/^\d{10}$/.test(value)) return value;
  return `(${value.slice(0, 3)}) ${value.slice(3, 6)}-${value.slice(6)}`;
}

export function validateNeighborhood(raw) {
  const value = String(raw || '').replace(/\s+/g, ' ').trim();
  if (value.length < 2 || value.length > 80) return null;
  if (/[\u0000-\u001F]/.test(value)) return null;
  return value;
}

export function validateNote(raw) {
  const value = String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim();
  if (value.length > 400) return { error: 'note' };
  return { value };
}

export function firstName(fullName) {
  const part = String(fullName || '').trim().split(/\s+/)[0];
  return part || 'Neighbor';
}

export function ordinal(n) {
  const value = Number(n);
  const tens = value % 100;
  const ones = value % 10;
  if (ones === 1 && tens !== 11) return `${value}st`;
  if (ones === 2 && tens !== 12) return `${value}nd`;
  if (ones === 3 && tens !== 13) return `${value}rd`;
  return `${value}th`;
}
