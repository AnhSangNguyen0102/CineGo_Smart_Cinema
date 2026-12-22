export function extractApiErrorMessage(err: unknown, fallback: string): string {
  const e = err as {
    message?: unknown;
    response?: { data?: { detail?: unknown } };
  } | null;

  const detail = e?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object' && 'msg' in item) {
          const loc = Array.isArray((item as { loc?: unknown }).loc)
            ? (item as { loc: unknown[] }).loc.filter((p) => p !== 'body').join('.')
            : '';
          const msg = String((item as { msg: unknown }).msg);
          return loc ? `${loc}: ${msg}` : msg;
        }
        return '';
      })
      .filter(Boolean);
    if (messages.length > 0) return messages.join(', ');
  }
  if (typeof e?.message === 'string' && e.message.trim()) {
    return e.message;
  }
  return fallback;
}
