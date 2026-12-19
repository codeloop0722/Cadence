/**
 * The list label comes from the first non-empty line of the original body.
 * Reading and editing views leave the body itself untouched.
 */
export function listLabel(body: string): string {
  const firstLine = String(body ?? '').split(/\r?\n/).find((line) => line.trim().length > 0);
  return firstLine ? firstLine.trim() : '未命名';
}
