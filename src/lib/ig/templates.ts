const TOKEN = /\{(nome|usuario|link|perguntas)\}/g;

export function renderTemplate(
  template: string,
  vars: {
    nome: string;
    usuario: string;
    link: string;
    perguntas: string;
  }
): string {
  return template.replace(
    TOKEN,
    (_, key: keyof typeof vars) => vars[key] ?? ''
  );
}

export function formatQuestions(
  prompts: { prompt: string; enabled: boolean; position: number }[]
): string {
  return prompts
    .filter((question) => question.enabled && question.prompt.trim())
    .sort((a, b) => a.position - b.position)
    .map((question, index) => `${index + 1}. ${question.prompt.trim()}`)
    .join('\n');
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Content Publishing API cap we enforce from our own publish log. */
export const PUBLISH_WINDOW_MS = 24 * 60 * 60 * 1000;
export const PUBLISH_LIMIT = 50;

export const PRIVATE_REPLY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
