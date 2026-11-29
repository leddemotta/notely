import { createHashRouter, Navigate } from 'react-router'
import { DEFAULT_ROUTE } from '@shared/constants/app'
import { AppLayout } from '@/layouts/app-layout'
import { RouteError } from '@/components/shared/route-error'
import { DailyTasksPage } from '@/modules/daily-tasks/daily-tasks-page'
import { ProjectsPage } from '@/modules/projects/projects-page'
import { ProjectDetailPage } from '@/modules/projects/project-detail-page'
import { BookmarksPage } from '@/modules/bookmarks/bookmarks-page'
import { ApiKeysPage } from '@/modules/api-keys/api-keys-page'
import { PasswordsPage } from '@/modules/passwords/passwords-page'
import { SettingsPage } from '@/modules/settings/settings-page'

/**
 * HashRouter keeps navigation working when the renderer is loaded from `file://` in the
 * packaged application (no server-side routing is available there).
 */
export const router = createHashRouter([
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate to={DEFAULT_ROUTE} replace /> },
      { path: 'tasks', element: <DailyTasksPage /> },
      { path: 'projects', element: <ProjectsPage /> },
      { path: 'projects/:projectId/:section?', element: <ProjectDetailPage /> },
      { path: 'bookmarks', element: <BookmarksPage /> },
      { path: 'api-keys', element: <ApiKeysPage /> },
      { path: 'passwords', element: <PasswordsPage /> },
      { path: 'settings/:section?', element: <SettingsPage /> },
      { path: '*', element: <RouteError notFound /> }
    ]
  }
])
