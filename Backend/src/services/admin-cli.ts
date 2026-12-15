import { parseArgs } from 'node:util';
import { z } from 'zod';
import { hashPassword } from '../lib/password.js';
import { DuplicateUserError, type UserRepository } from '../repositories/user.repository.js';

export interface AdminCliDeps {
  users: UserRepository;
  /** Parolayı ekranda göstermeden ister (testte sahte). */
  readPassword: (prompt: string) => Promise<string>;
}

// shortcut: geliştirme için 6 karakter, canlıya almadan önce 12'ye döndür (hesapları yeni parolayla yeniden aç; parola değiştirme komutu yok).
const MIN_PASSWORD = 6;
const MAX_PASSWORD = 256;
const emailSchema = z.string().trim().toLowerCase().max(190).pipe(z.email());

const roleSchema = z.enum(['member', 'admin']);

const USAGE = [
  'Kullanım: npm run admin -- <komut>',
  '  olustur --eposta <e-posta> --rol <member|admin>   hesap açar (member: kullanıcı, admin: yönetici);',
  '                                                    parola gizli girişle iki kez sorulur',
];

function usageError(log: (line: string) => void, message: string): number {
  log(`Hata: ${message}`);
  for (const line of USAGE) log(line);
  return 2;
}

/**
 * `npm run admin -- olustur --eposta <e-posta> --rol <member|admin>`: kullanıcı ya da yönetici hesabı açar. Rol
 * her zaman açıkça yazılır (varsayılan yok), böylece unutulan bir bayrak yetki vermez. Parola komut satırı
 * argümanı olarak alınmaz (kabuk geçmişine yazılır); gizli istemden okunur ve hiçbir yere yazdırılmaz.
 * Çıkış kodu: 0 / 1 (hesap açılamadı) / 2 (hatalı kullanım).
 */
export async function runAdminCli(
  argv: string[],
  deps: AdminCliDeps,
  log: (line: string) => void,
): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { eposta: { type: 'string' }, rol: { type: 'string' } },
    });
  } catch (error) {
    return usageError(log, error instanceof Error ? error.message : String(error));
  }
  if (parsed.positionals.length !== 1 || parsed.positionals[0] !== 'olustur') {
    return usageError(log, 'bilinmeyen ya da eksik komut');
  }
  const email = emailSchema.safeParse(parsed.values.eposta);
  if (!email.success) return usageError(log, '--eposta geçerli bir e-posta adresi olmalı');
  const role = roleSchema.safeParse(parsed.values.rol);
  if (!role.success) return usageError(log, '--rol member ya da admin olmalı');

  if (await deps.users.findByEmail(email.data)) {
    log(`Hata: ${email.data} ile bir hesap zaten var.`);
    return 1;
  }

  const password = await deps.readPassword('Parola: ');
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
    log(`Hata: parola ${MIN_PASSWORD} ile ${MAX_PASSWORD} karakter arasında olmalı.`);
    return 1;
  }
  if ((await deps.readPassword('Parola (tekrar): ')) !== password) {
    log('Hata: iki parola uyuşmuyor, hesap açılmadı.');
    return 1;
  }

  try {
    await deps.users.create({
      email: email.data,
      passwordHash: await hashPassword(password),
      role: role.data,
    });
  } catch (error) {
    if (error instanceof DuplicateUserError) {
      log(`Hata: ${email.data} ile bir hesap zaten var.`);
      return 1;
    }
    throw error;
  }
  log(`Hesap oluşturuldu (${role.data}): ${email.data}`);
  return 0;
}
