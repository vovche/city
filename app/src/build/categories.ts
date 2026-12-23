// Pure registry of the build categories (the bottom bar, keys 1-6) and the tools in each.
import type { Tool } from './editor-types';

export type CategoryId = 'roads' | 'zones' | 'buildings' | 'nature' | 'fences' | 'bulldozer';

export interface SubTool {
  id: Tool;
  label: string;
}

export interface Category {
  id: CategoryId;
  /** `KeyboardEvent.key` that selects it */
  key: string;
  label: string;
  /** the first one is the default tool of the category */
  tools: readonly [SubTool, ...SubTool[]];
}

export const CATEGORIES: readonly Category[] = [
  {
    id: 'roads',
    key: '1',
    label: 'Дороги',
    tools: [{ id: 'road', label: 'Дорога' }],
  },
  { id: 'zones', key: '2', label: 'Зони', tools: [{ id: 'zone', label: 'Зона' }] },
  {
    id: 'buildings',
    key: '3',
    label: 'Будинки',
    tools: [
      { id: 'select', label: 'Вибір' },
      { id: 'building', label: 'Новий будинок' },
    ],
  },
  {
    id: 'nature',
    key: '4',
    label: 'Природа',
    tools: [
      { id: 'tree', label: 'Дерево' },
      { id: 'brush', label: 'Пензель' },
      { id: 'clear', label: 'Вирубка' },
    ],
  },
  {
    id: 'fences',
    key: '5',
    label: 'Огорожі',
    tools: [{ id: 'fence', label: 'Паркан' }],
  },
  {
    id: 'bulldozer',
    key: '6',
    label: 'Бульдозер',
    tools: [{ id: 'bulldozer', label: 'Знести' }],
  },
];

export const DEFAULT_CATEGORY: CategoryId = 'buildings';

export function categoryById(id: string): Category | undefined {
  return CATEGORIES.find(c => c.id === id);
}

export function categoryForKey(key: string): Category | undefined {
  return CATEGORIES.find(c => c.key === key);
}

/** The category a tool belongs to. */
export function categoryOfTool(tool: Tool): CategoryId {
  return CATEGORIES.find(c => c.tools.some(t => t.id === tool))?.id ?? DEFAULT_CATEGORY;
}

/** Tool a category starts with, or null for an unknown id. */
export function defaultTool(id: string): Tool | null {
  return categoryById(id)?.tools[0].id ?? null;
}

/** Label of a tool for the properties panel. */
export function toolLabel(tool: Tool): string {
  for (const c of CATEGORIES) for (const t of c.tools) if (t.id === tool) return t.label;
  return tool;
}
