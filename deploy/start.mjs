const required = [
  'IG_DATA_KEY',
  'IG_SESSION_SECRET',
  'CRON_SECRET',
  'DATABASE_URL',
  'APP_URL',
];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`[comentaai] Variáveis obrigatórias: ${missing.join(', ')}`);
  process.exit(1);
}

const { spawn } = await import('node:child_process');

function run(command, args, env = process.env) {
  return spawn(command, args, { stdio: 'inherit', env });
}

function startApp() {
  const env = { ...process.env };
  delete env.COMENTAAI_INITIAL_DATA;
  const app = run(
    './node_modules/.bin/next',
    ['start', '-H', '0.0.0.0', '-p', process.env.PORT || '3000'],
    env
  );
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => app.kill(signal));
  }
  app.on('exit', (exitCode) => process.exit(exitCode ?? 1));
}

const push = run('./node_modules/.bin/prisma', ['db', 'push', '--skip-generate']);
push.on('exit', (code) => {
  if (code !== 0) process.exit(code || 1);
  if (
    process.env.COMENTAAI_INITIAL_DATA ||
    process.env.COMENTAAI_REQUIRE_INITIAL_DATA === '1'
  ) {
    const bootstrap = run('./node_modules/.bin/tsx', [
      'scripts/bootstrap-production.ts',
    ]);
    bootstrap.on('exit', (bootstrapCode) => {
      if (bootstrapCode !== 0) process.exit(bootstrapCode || 1);
      startApp();
    });
  } else {
    startApp();
  }
});
