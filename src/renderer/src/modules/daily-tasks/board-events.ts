const INTERACTIVE = 'button, a, input, textarea, select, [role="menuitem"], [role="menuitemradio"]'

/**
 * True when a pointer or click event on a card is meant for the card itself: not for one of its
 * buttons, links or inputs, and not for an open menu (menus are portals, so their React events
 * bubble to the card although they are elsewhere in the page).
 */
export function isCardSurfaceEvent(event: { currentTarget: EventTarget; target: EventTarget }) {
  const card = event.currentTarget as Element
  const target = event.target as Element
  return card.contains(target) && !target.closest(INTERACTIVE)
}
