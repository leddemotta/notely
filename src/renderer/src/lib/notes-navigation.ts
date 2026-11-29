/** Opens the notes section of the project in the URL and triggers a notes-workspace action. */
export function createNoteInOpenProject(
  navigate: (path: string) => void,
  onNoProject: () => void,
  eventName: 'notely:new-note' | 'notely:import' | 'notely:template' = 'notely:new-note'
): void {
  const match = /#\/projects\/([^/?]+)/.exec(window.location.hash)
  if (!match) {
    navigate('/projects')
    onNoProject()
    return
  }
  navigate(`/projects/${match[1]}/notes`)
  setTimeout(() => window.dispatchEvent(new CustomEvent(eventName)), 250)
}
