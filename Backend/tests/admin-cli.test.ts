import { describe, expect, it, vi } from 'vitest';
import { verifyPassword } from '../src/lib/password.js';
import { runAdminCli } from '../src/services/admin-cli.js';
import { ADMIN, fakeUsers } from './auth-helpers.js';

const NEW_EMAIL = 'yeni@example.com';
const GOOD = 'uzun-ve-guvenli-parola-9';

async function setup(answers: string[]) {
  const users = await fakeUsers();
  const queue = [...answers];
  const readPassword = vi.fn(async () => queue.shift() ?? '');
  const lines: string[] = [];
  const run = (argv: string[]) =>
    runAdminCli(argv, { users, readPassword }, (line) => lines.push(line));
  return { users, readPassword, lines, run };
}

describe('npm run admin -- olustur', () => {
  it('parolayı iki kez ister, özetini kaydeder; çıktıda parola geçmez', async () => {
    const { users, readPassword, lines, run } = await setup([GOOD, GOOD]);
    const code = await run(['olustur', '--eposta', ` ${NEW_EMAIL.toUpperCase()} `]);
    expect(code).toBe(0);
    expect(readPassword).toHaveBeenCalledTimes(2);
    const created = users.list.find((u) => u.email === NEW_EMAIL);
    expect(created?.role).toBe('admin');
    expect(created?.passwordHash).not.toContain(GOOD);
    expect(await verifyPassword(GOOD, created!.passwordHash)).toBe(true);
    expect(lines.join('\n')).toContain(NEW_EMAIL);
    expect(lines.join('\n')).not.toContain(GOOD);
  });

  it('iki parola uyuşmazsa hesap açmaz (çıkış 1)', async () => {
    const { users, lines, run } = await setup([GOOD, `${GOOD}x`]);
    expect(await run(['olustur', '--eposta', NEW_EMAIL])).toBe(1);
    expect(users.list).toHaveLength(1);
    expect(lines.join('\n')).toMatch(/uyuşmuyor/);
  });

  it('12 karakterden kısa parolayı reddeder (çıkış 1)', async () => {
    const { users, run } = await setup(['kisa-123', 'kisa-123']);
    expect(await run(['olustur', '--eposta', NEW_EMAIL])).toBe(1);
    expect(users.list).toHaveLength(1);
  });

  it('e-posta zaten kayıtlıysa parola sormadan durur (çıkış 1)', async () => {
    const { readPassword, run } = await setup([GOOD, GOOD]);
    expect(await run(['olustur', '--eposta', ADMIN.email])).toBe(1);
    expect(readPassword).not.toHaveBeenCalled();
  });

  it('geçersiz e-postada, eksik bayrakta ve bilinmeyen komutta kullanımı gösterir (çıkış 2)', async () => {
    const { readPassword, lines, run } = await setup([GOOD, GOOD]);
    expect(await run(['olustur', '--eposta', 'degil'])).toBe(2);
    expect(await run(['olustur'])).toBe(2);
    expect(await run(['sil'])).toBe(2);
    expect(await run([])).toBe(2);
    expect(readPassword).not.toHaveBeenCalled();
    expect(lines.join('\n')).toContain('Kullanım: npm run admin');
  });
});
