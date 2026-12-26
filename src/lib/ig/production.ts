export function productionConfigErrors(
  env: Record<string, string | undefined>
): string[] {
  const errors: string[] = [];
  if (!/^[0-9a-fA-F]{64}$/.test(env.IG_DATA_KEY || '')) errors.push('IG_DATA_KEY');
  if ((env.IG_SESSION_SECRET || '').length < 16) errors.push('IG_SESSION_SECRET');
  if ((env.CRON_SECRET || '').length < 16) errors.push('CRON_SECRET');
  if (!/^postgres(ql)?:\/\//.test(env.DATABASE_URL || '')) errors.push('DATABASE_URL');
  try {
    const url = new URL(env.APP_URL || '');
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      errors.push('APP_URL');
    }
  } catch {
    errors.push('APP_URL');
  }
  return errors;
}

export function assertProductionConfig(): void {
  if (
    process.env.NODE_ENV !== 'production' ||
    process.env.NEXT_PHASE === 'phase-production-build'
  ) {
    return;
  }
  const errors = productionConfigErrors(process.env);
  if (errors.length) {
    throw new Error(
      `[comentaai] Variáveis de produção ausentes ou inválidas: ${errors.join(', ')}`
    );
  }
}

export function signupAllowed(operatorCount: number): boolean {
  return operatorCount === 0;
}
