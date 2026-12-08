import { SearchIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { useT } from '@/i18n'
import { useUiStore } from '@/stores/ui-store'

/** Search box shown in the title bar; it opens the command palette (Ctrl+K). */
export function SearchButton(): React.JSX.Element {
  const t = useT()
  const openPalette = useUiStore((state) => state.setCommandPaletteOpen)

  return (
    <Button
      variant="outline"
      size="sm"
      data-tour="search"
      className="bg-muted/40 text-muted-foreground h-7 w-56 justify-start gap-2 pr-1.5 font-normal shadow-none xl:w-64"
      onClick={() => openPalette(true)}
    >
      <SearchIcon className="size-3.5" />
      <span className="flex-1 truncate text-left text-xs">{t('titlebar.search')}</span>
      <KbdGroup>
        <Kbd>Ctrl</Kbd>
        <Kbd>K</Kbd>
      </KbdGroup>
    </Button>
  )
}
