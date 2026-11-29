// The home has four places (Home, Decorate, Bag, World). Each opens a tray of what lives there. Scripts say what they
// want by its old dock name and this opens the right tray and picks the item, so a layout change is fixed in one place.
const PLACE = {
  Write: ['Home', 'Write a page'],
  Letters: ['Home', 'Letters'],
  Journal: ['Bag', 'Journal'],
  Decorate: ['Decorate', 'Rearrange the room'],
  Atelier: ['Decorate', 'Website atelier'],
  Mirror: ['Decorate', 'Hall mirror'],
  Website: ['World', 'My website'],
  Settings: ['World', 'Settings'],
  Neighbours: ['World', 'Neighbours'],
}

export async function go(page, what, opts = {}) {
  const [place, item] = PLACE[what] ?? [null, what]
  if (!place) throw new Error(`go(): no such place ${what}`)
  await page.locator('.dock-four').getByRole('button', { name: new RegExp(`^${place}`) }).click(opts)
  await page.getByRole('menuitem', { name: new RegExp(`^${item}`) }).click(opts)
}
