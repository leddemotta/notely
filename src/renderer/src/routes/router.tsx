import { createHashRouter, Navigate } from 'react-router'
import { DEFAULT_ROUTE } from '@shared/constants/app'
import { AppLayout } from '@/layouts/app-layout'
import { RouteError } from '@/components/shared/route-error'
import { DailyTasksPage } from '@/modules/daily-tasks/daily-tasks-page'
import { ProjectsPage } from '@/modules/projects/projects-page'
import { ProjectDetailPage } from '@/modules/projects/project-detail-page'
import { BookmarksPage } from '@/modules/bookmarks/bookmarks-page'
import { VaultPage } from '@/modules/vault/vault-page'
import { SettingsPage } from '@/modules/settings/settings-page'
import { QuickNoteWindowPage } from '@/modules/daily-tasks/quick-note-window-page'

/**
 * HashRouter keeps navigation working when the renderer is loaded from `file://` in the
 * packaged application (no server-side routing is available there).
 */
export const router = createHashRouter([
  // Floating quick note window (a separate BrowserWindow, no sidebar or title bar of the app).
  {
    path: '/quick-note-window',
    element: <QuickNoteWindowPage />,
    errorElement: <RouteError />
  },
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
      // API keys moved under Passwords; the old route keeps working.
      { path: 'api-keys', element: <Navigate to="/passwords/api-keys" replace /> },
      { path: 'passwords/:section?', element: <VaultPage /> },
      { path: 'settings/:section?', element: <SettingsPage /> },
      { path: '*', element: <RouteError notFound /> }
    ]
  }
])
