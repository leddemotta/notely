import { useEffect, useMemo, useState } from 'react'
import type { McpToolInfo } from '@shared/schemas/mcp'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { useT, type MessageKey } from '@/i18n'
import { en } from '@/i18n/en'
import { notely } from '@/lib/notely-api'

const GROUPS = [
  'projects',
  'tasks',
  'tags',
  'notes',
  'quickNotes',
  'bookmarks',
  'media',
  'search'
] as const
type Group = (typeof GROUPS)[number]

const GROUP_KEYS: Record<Group, MessageKey> = {
  projects: 'mcp.toolGroupProjects',
  tasks: 'mcp.toolGroupTasks',
  tags: 'mcp.toolGroupTags',
  notes: 'mcp.toolGroupNotes',
  quickNotes: 'mcp.toolGroupQuickNotes',
  bookmarks: 'mcp.toolGroupBookmarks',
  media: 'mcp.toolGroupMedia',
  search: 'mcp.toolGroupSearch'
}

function groupOf(name: string): Group {
  if (name.includes('project')) return 'projects'
  if (name.includes('quick_note')) return 'quickNotes'
  if (name.includes('task')) return 'tasks'
  if (name.includes('tag')) return 'tags'
  if (name.includes('note') || name.includes('folder')) return 'notes'
  if (name.includes('bookmark')) return 'bookmarks'
  if (name.includes('media')) return 'media'
  return 'search'
}

/** A translated one-line description when the dictionary has one, else the tool's own (English). */
function describeKey(name: string): MessageKey | null {
  const key = `mcp.tool.${name}`
  return key in en ? (key as MessageKey) : null
}

/** Settings › AI agents › Available tools: what agents can call, grouped, in an accordion. */
export function McpToolsList(): React.JSX.Element | null {
  const t = useT()
  const [tools, setTools] = useState<McpToolInfo[]>([])

  useEffect(() => {
    let active = true
    void notely.mcp
      .listTools()
      .then((next) => active && setTools(next))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const grouped = useMemo(() => {
    const map = new Map<Group, McpToolInfo[]>()
    for (const tool of tools) {
      const group = groupOf(tool.name)
      map.set(group, [...(map.get(group) ?? []), tool])
    }
    return GROUPS.filter((group) => map.has(group)).map((group) => ({
      group,
      tools: map.get(group)!
    }))
  }, [tools])

  if (tools.length === 0) return null

  return (
    <div className="mb-6" data-slot="mcp-tools">
      <h3 className="text-muted-foreground mb-1 text-xs font-medium uppercase">
        {t('mcp.toolsTitle', { count: tools.length })}
      </h3>
      <p className="text-muted-foreground mb-2 text-xs">{t('mcp.toolsHint')}</p>
      <Accordion multiple className="rounded-lg">
        {grouped.map(({ group, tools: list }) => (
          <AccordionItem key={group} value={group}>
            <AccordionTrigger className="px-4 py-3 hover:no-underline">
              <span className="flex items-center gap-2">
                {t(GROUP_KEYS[group])}
                <Badge variant="secondary" className="tabular-nums">
                  {list.length}
                </Badge>
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <ul className="divide-y">
                {list.map((tool) => {
                  const key = describeKey(tool.name)
                  return (
                    <li key={tool.name} className="flex items-start justify-between gap-4 py-2">
                      <div className="min-w-0">
                        <code className="font-mono text-xs font-medium select-text">
                          {tool.name}
                        </code>
                        <p className="text-muted-foreground text-xs select-text">
                          {key ? t(key) : tool.description}
                        </p>
                      </div>
                      <Badge variant={tool.readOnly ? 'outline' : 'secondary'} className="shrink-0">
                        {tool.readOnly ? t('mcp.toolReadOnly') : t('mcp.toolWrites')}
                      </Badge>
                    </li>
                  )
                })}
              </ul>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  )
}
