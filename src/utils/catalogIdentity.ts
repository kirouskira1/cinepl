export function normalizedCatalogTitle(title: string): string {
  return title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

// Explicit aliases avoid combining unrelated works that happen to share a title.
export function catalogAlias(title: string): string | undefined {
  const normalized = normalizedCatalogTitle(title);
  if (['8 em istambul', '8 em istambul bir baskadir'].includes(normalized)) return '8 em istambul';
  if (['30 dias de noite 1', '30 dias dias e noite 1'].includes(normalized)) return '30 dias de noite 1';
  return undefined;
}

export function savedContentIdentity(item: { id: number; title: string }, type: string): string {
  return `${type}:${catalogAlias(item.title) || item.id}`;
}

export function catalogSearchText(title: string): string {
  const alias = catalogAlias(title);
  if (alias === '8 em istambul') return '8 em istambul bir baskadir';
  if (alias === '30 dias de noite 1') return '30 dias de noite 1 30 dias dias e noite 1';
  return normalizedCatalogTitle(title);
}
