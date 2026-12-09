export interface EditorHeading {
  level: number;
  title: string;
  position: number;
}

export interface OutlineEntry extends EditorHeading {
  id: string;
  children: OutlineEntry[];
}

export function buildOutline(headings: readonly EditorHeading[]): OutlineEntry[] {
  const roots: OutlineEntry[] = [];
  const ancestors: OutlineEntry[] = [];
  const occurrences = new Map<string, number>();

  for (const heading of headings) {
    const identity = `${heading.level}:${heading.title}`;
    const occurrence = (occurrences.get(identity) ?? 0) + 1;
    occurrences.set(identity, occurrence);
    const entry = { ...heading, id: `${identity}:${occurrence}`, children: [] };
    while (ancestors.length && ancestors.at(-1)!.level >= entry.level) ancestors.pop();
    const parent = ancestors.at(-1);
    (parent?.children ?? roots).push(entry);
    ancestors.push(entry);
  }
  return roots;
}
