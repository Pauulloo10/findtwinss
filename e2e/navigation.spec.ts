import { expect, test } from '@playwright/test'

test('modifier la configuration conserve la partie après annulation et la quitte après confirmation', async ({
  page,
}) => {
  await page.route('**/api/me', (route) => route.fulfill({ status: 401 }))
  await page.goto('/configuration')
  await page.getByRole('button', { name: 'Commencer' }).click()
  const card = page.getByRole('button', { name: /^Carte 1,/ })
  await card.click()
  const visibleName = await card.innerText()
  const change = page.getByRole('link', { name: 'Modifier la configuration' })
  page.once('dialog', (dialog) => dialog.dismiss())
  await change.click()
  await expect(page).toHaveURL(/\/jouer$/)
  await expect(card).toHaveText(visibleName, { useInnerText: true })
  page.once('dialog', (dialog) => dialog.accept())
  await change.click()
  await expect(page).toHaveURL(/\/configuration$/)
})
