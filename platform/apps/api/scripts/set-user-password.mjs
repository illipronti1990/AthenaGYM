#!/usr/bin/env node
/**
 * Define a senha de um usuário existente e ativo. A senha é digitada no terminal e não aparece na tela.
 * Uso (em platform/apps/api): node scripts/set-user-password.mjs email@exemplo.com
 */
import 'dotenv/config';
import readline from 'node:readline';
import { createClient } from '@supabase/supabase-js';

const email = (process.argv[2] || '').trim().toLowerCase();
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    process.stdout.write(question);
    rl._writeToOutput = () => {};
    rl.question('', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

if (!email.includes('@')) fail('Informe o e-mail: node scripts/set-user-password.mjs email@exemplo.com');
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  fail('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY não encontrados. Rode dentro de platform/apps/api.');
}

const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: profile, error } = await admin
  .from('profiles')
  .select('id, status')
  .eq('email', email)
  .is('deleted_at', null)
  .maybeSingle();
if (error) fail(`Falha ao consultar o banco: ${error.message}`);
if (!profile) fail('Nenhuma conta ativa com este e-mail.');
if (profile.status === 'inactive') fail('Esta conta está desativada.');

console.log(`Conta encontrada: ${email}. A senha não aparece enquanto você digita.`);
const password = await askHidden('Nova senha (mínimo 8 caracteres): ');
if (password !== password.trim()) fail('A senha tem espaço no começo ou no fim. Nada foi alterado.');
if (password.length < 8) fail('Senha curta demais. Nada foi alterado.');
if ((await askHidden('Repita a nova senha: ')) !== password) {
  fail('As senhas não coincidem. Nada foi alterado.');
}

const { error: updateError } = await admin.auth.admin.updateUserById(profile.id, { password });
if (updateError) fail(`Não foi possível alterar: ${updateError.message}`);
const { error: flagError } = await admin
  .from('profiles')
  .update({ must_set_password: false })
  .eq('id', profile.id);
if (flagError) fail(`Senha alterada, mas o perfil não foi atualizado: ${flagError.message}`);
console.log(`Senha alterada (${password.length} caracteres). Testando o login...`);

const anonKey = process.env.SUPABASE_ANON_KEY;
if (!anonKey) fail('SUPABASE_ANON_KEY não encontrada: não foi possível testar o login.');
const client = createClient(process.env.SUPABASE_URL, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { error: loginError } = await client.auth.signInWithPassword({ email, password });
if (loginError?.code === 'invalid_credentials') fail('LOGIN FALHOU: a senha não foi aceita.');
if (loginError) {
  fail('A senha FOI alterada, mas o login está limitado agora. Aguarde 15 minutos sem tentar e entre no site.');
}
await client.auth.signOut({ scope: 'local' });
console.log('LOGIN OK. Entre em https://movvoerp.com.br/login');
