import type { Translate } from '@/i18n'
import { cn } from '@/lib/utils'

/** Four-segment strength bar for a password score from 0 to 4 (-1 hides the label). */
export function StrengthMeter({ t, score }: { t: Translate; score: number }): React.JSX.Element {
  const labels = [
    t('generator.weak'),
    t('generator.weak'),
    t('generator.fair'),
    t('generator.strong'),
    t('generator.veryStrong')
  ]
  return (
    <div className="flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className={cn(
              'h-1 flex-1 rounded-full',
              score > index
                ? score <= 1
                  ? 'bg-destructive'
                  : score === 2
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                : 'bg-muted'
            )}
          />
        ))}
      </div>
      {score >= 0 && (
        <span className="text-muted-foreground w-20 text-right text-xs">{labels[score]}</span>
      )}
    </div>
  )
}
