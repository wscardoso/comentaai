import type { Automation, InboundComment, MatchMode } from './types';

export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function keywordMatches(
  comment: string,
  keywordField: string,
  mode: MatchMode
): boolean {
  const text = normalizeText(comment);
  const keywords = keywordField
    .split(',')
    .map((part) => normalizeText(part))
    .filter(Boolean);
  if (!text || keywords.length === 0) return false;

  return keywords.some((keyword) => {
    if (mode === 'exact') return text === keyword;
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(
      `(?:^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`,
      'u'
    );
    return pattern.test(text);
  });
}

export function selectAutomation(
  automations: Automation[],
  comment: InboundComment
): Automation | null {
  const matches = automations.filter((automation) => {
    if (!automation.enabled) return false;
    if (
      !keywordMatches(comment.text, automation.keyword, automation.matchMode)
    ) {
      return false;
    }
    if (automation.scope === 'one_post') {
      if (!automation.postId || automation.postId !== comment.mediaId) {
        return false;
      }
    }
    return true;
  });

  matches.sort((a, b) => {
    const byLength =
      normalizeText(b.keyword).length - normalizeText(a.keyword).length;
    if (byLength !== 0) return byLength;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return matches[0] ?? null;
}

export function automationTags(automation: {
  scope: Automation['scope'];
  kind: Automation['kind'];
  followerOnly: boolean;
  accent: Automation['accent'];
}): string[] {
  const tags = [automation.scope === 'one_post' ? 'Um post' : 'Todos os posts'];
  if (automation.kind === 'agent') tags.push('Agente');
  if (automation.followerOnly) tags.push('Só seguidores');
  if (automation.accent === 'black') tags.push('Black');
  return tags;
}
