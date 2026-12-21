import { describe, expect, it, vi } from 'vitest';
import { verifyPassword } from '../src/lib/password.js';
import { DuplicateUserError } from '../src/repositories/user.repository.js';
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
  it('parolayı iki kez ister, özetini kaydeder, rolü --rol ile verilir; çıktıda parola geçmez', async () => {
    const { users, readPassword, lines, run } = await setup([GOOD, GOOD]);
    const code = await run([
      'olustur',
      '--eposta',
      ` ${NEW_EMAIL.toUpperCase()} `,
      '--rol',
      'member',
    ]);
    expect(code).toBe(0);
    expect(readPassword).toHaveBeenCalledTimes(2);
    const created = users.list.find((u) => u.email === NEW_EMAIL);
    expect(created?.role).toBe('member');
    expect(created?.passwordHash).not.toContain(GOOD);
    expect(await verifyPassword(GOOD, created!.passwordHash)).toBe(true);
    expect(lines.join('\n')).toContain(NEW_EMAIL);
    expect(lines.join('\n')).toContain('member');
    expect(lines.join('\n')).not.toContain(GOOD);
  });

  it('--rol admin yönetici hesabı açar', async () => {
    const { users, run } = await setup([GOOD, GOOD]);
    expect(await run(['olustur', '--eposta', NEW_EMAIL, '--rol', 'admin'])).toBe(0);
    expect(users.list.find((u) => u.email === NEW_EMAIL)?.role).toBe('admin');
  });

  it('iki parola uyuşmazsa hesap açmaz (çıkış 1)', async () => {
    const { users, lines, run } = await setup([GOOD, `${GOOD}x`]);
    const before = users.list.length;
    expect(await run(['olustur', '--eposta', NEW_EMAIL, '--rol', 'member'])).toBe(1);
    expect(users.list).toHaveLength(before);
    expect(lines.join('\n')).toMatch(/uyuşmuyor/);
  });

  it('6 karakterden kısa parolayı reddeder (çıkış 1)', async () => {
    const { users, run } = await setup(['abc12', 'abc12']);
    const before = users.list.length;
    expect(await run(['olustur', '--eposta', NEW_EMAIL, '--rol', 'member'])).toBe(1);
    expect(users.list).toHaveLength(before);
  });

  it('6 karakterlik kısa parolayı kabul eder (geliştirme için gevşetildi)', async () => {
    const { users, run } = await setup(['abc123', 'abc123']);
    expect(await run(['olustur', '--eposta', NEW_EMAIL, '--rol', 'member'])).toBe(0);
    expect(users.list.find((u) => u.email === NEW_EMAIL)?.role).toBe('member');
  });

  it('e-posta zaten kayıtlıysa parola sormadan durur (çıkış 1)', async () => {
    const { readPassword, run } = await setup([GOOD, GOOD]);
    expect(await run(['olustur', '--eposta', ADMIN.email, '--rol', 'member'])).toBe(1);
    expect(readPassword).not.toHaveBeenCalled();
  });

  it('geçersiz e-postada, eksik ya da geçersiz --rol, eksik bayrakta ve bilinmeyen komutta kullanımı gösterir (çıkış 2)', async () => {
    const { users, readPassword, lines, run } = await setup([GOOD, GOOD]);
    const before = users.list.length;
    expect(await run(['olustur', '--eposta', 'degil', '--rol', 'member'])).toBe(2);
    // Rolsüz komut sessizce yönetici (ya da kullanıcı) açmamalı: rol her zaman açıkça yazılır.
    expect(await run(['olustur', '--eposta', NEW_EMAIL])).toBe(2);
    expect(await run(['olustur', '--eposta', NEW_EMAIL, '--rol', 'superadmin'])).toBe(2);
    expect(await run(['olustur', '--rol', 'member'])).toBe(2);
    expect(await run(['olustur'])).toBe(2);
    expect(await run(['sil'])).toBe(2);
    expect(await run([])).toBe(2);
    expect(readPassword).not.toHaveBeenCalled();
    expect(users.list).toHaveLength(before);
    expect(lines.join('\n')).toContain('Kullanım: npm run admin');
    expect(lines.join('\n')).toContain('--rol');
  });

  it('bilinmeyen seçenekte kullanımı gösterir (çıkış 2), parola sormaz', async () => {
    const { readPassword, lines, run } = await setup([GOOD, GOOD]);
    expect(await run(['olustur', '--eposta', NEW_EMAIL, '--rol', 'member', '--sifre', 'x'])).toBe(
      2,
    );
    expect(readPassword).not.toHaveBeenCalled();
    expect(lines.join('\n')).toContain('Kullanım: npm run admin');
  });

  it('kontrolden sonra aynı e-posta başka yerden açılmışsa "zaten var" der (çıkış 1)', async () => {
    const { users, lines, run } = await setup([GOOD, GOOD]);
    users.create = async () => {
      throw new DuplicateUserError(NEW_EMAIL);
    };
    expect(await run(['olustur', '--eposta', NEW_EMAIL, '--rol', 'member'])).toBe(1);
    expect(lines.join('\n')).toContain('zaten var');
  });

  it('beklenmeyen kayıt hatası yukarı atılır, "hesap oluşturuldu" denmez', async () => {
    const { users, lines, run } = await setup([GOOD, GOOD]);
    users.create = async () => {
      throw new Error('db düştü');
    };
    await expect(run(['olustur', '--eposta', NEW_EMAIL, '--rol', 'member'])).rejects.toThrow(
      'db düştü',
    );
    expect(lines.join('\n')).not.toContain('Hesap oluşturuldu');
  });
});
