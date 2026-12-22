import { expect } from '@playwright/test'

export const selectSpecies = async (page, name) => {
  const species = page.getByRole('combobox', { name: 'Species' })
  await species.fill(name)
  await species.press('ArrowDown')
  await species.press('Enter')
  await expect(species).toHaveValue(name)
  return species
}
