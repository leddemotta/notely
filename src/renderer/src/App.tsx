import { RouterProvider } from 'react-router'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/sonner'
import { useApplyTheme } from '@/hooks/use-theme'
import { router } from '@/routes/router'

export default function App(): React.JSX.Element {
  useApplyTheme()
  return (
    <TooltipProvider delay={300}>
      <RouterProvider router={router} />
      <Toaster />
    </TooltipProvider>
  )
}
