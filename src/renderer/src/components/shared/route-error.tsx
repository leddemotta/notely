import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { CompassIcon, TriangleAlertIcon } from 'lucide-react'
import { DEFAULT_ROUTE } from '@shared/constants/app'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/shared/empty-state'
import { useT } from '@/i18n'

interface RouteErrorProps {
  notFound?: boolean
}

export function RouteError({ notFound = false }: RouteErrorProps): React.JSX.Element {
  const t = useT()
  const routeError = useRouteErrorSafe()
  const error = notFound ? null : routeError
  const is404 = notFound || (isRouteErrorResponse(error) && error.status === 404)
  const message =
    error instanceof Error
      ? error.message
      : isRouteErrorResponse(error)
        ? error.statusText
        : undefined

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <EmptyState
        className="w-full max-w-md"
        icon={is404 ? CompassIcon : TriangleAlertIcon}
        title={is404 ? t('error.notFoundTitle') : t('error.genericTitle')}
        description={
          is404 ? t('error.notFoundDescription') : (message ?? t('error.genericDescription'))
        }
        action={
          <div className="flex gap-2">
            <Button render={<Link to={DEFAULT_ROUTE} />} variant="outline">
              {t('error.goHome')}
            </Button>
            {!is404 && (
              <Button onClick={() => window.location.reload()}>{t('error.reload')}</Button>
            )}
          </div>
        }
      />
    </div>
  )
}

function useRouteErrorSafe(): unknown {
  try {
    return useRouteError()
  } catch {
    return null
  }
}
