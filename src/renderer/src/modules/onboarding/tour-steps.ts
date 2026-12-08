import type { MessageKey } from '@/i18n'
import type { Placement } from '@/lib/tour-placement'

export interface TourStep {
  id: string
  /** CSS selector of the highlighted element; none shows the card in the middle of the window. */
  target?: string
  /** Route the step needs (the tour navigates there first). */
  route?: string
  placement?: Placement
  title: MessageKey
  body: MessageKey
}

/** The guided tour; `data-tour` attributes in the layout and pages mark the targets. */
export const TOUR_STEPS: TourStep[] = [
  { id: 'welcome', route: '/tasks', title: 'tour.welcomeTitle', body: 'tour.welcomeBody' },
  {
    id: 'nav',
    target: '[data-tour="nav"]',
    placement: 'right',
    title: 'tour.navTitle',
    body: 'tour.navBody'
  },
  {
    id: 'task-adder',
    target: '[data-tour="task-adder"]',
    route: '/tasks',
    placement: 'bottom',
    title: 'tour.addTitle',
    body: 'tour.addBody'
  },
  {
    id: 'board',
    target: '[data-tour="board"]',
    route: '/tasks',
    placement: 'top',
    title: 'tour.boardTitle',
    body: 'tour.boardBody'
  },
  {
    id: 'quick-notes',
    target: '[data-tour="quick-notes"]',
    route: '/tasks',
    placement: 'bottom',
    title: 'tour.quickNotesTitle',
    body: 'tour.quickNotesBody'
  },
  {
    id: 'calendar',
    target: '[data-tour="calendar"]',
    route: '/tasks',
    placement: 'bottom',
    title: 'tour.calendarTitle',
    body: 'tour.calendarBody'
  },
  {
    id: 'projects',
    target: '[data-tour="nav-projects"]',
    placement: 'right',
    title: 'tour.projectsTitle',
    body: 'tour.projectsBody'
  },
  {
    id: 'vault',
    target: '[data-tour="nav-passwords"]',
    placement: 'right',
    title: 'tour.vaultTitle',
    body: 'tour.vaultBody'
  },
  {
    id: 'search',
    target: '[data-tour="search"]',
    placement: 'bottom',
    title: 'tour.searchTitle',
    body: 'tour.searchBody'
  },
  {
    id: 'settings',
    target: '[data-tour="nav-settings"]',
    placement: 'right',
    title: 'tour.settingsTitle',
    body: 'tour.settingsBody'
  }
]
