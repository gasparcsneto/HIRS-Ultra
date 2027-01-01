import { readFile } from 'node:fs/promises'
import type { Locator, Page } from '@playwright/test'
import { anonymous, expect, openPage, openSavedMemoryWithControlledClock, test, verifyWidths, visit } from './helpers'

anonymous('protege leituras e encerra a sessão local', async ({ page }) => {
  expect((await page.request.get('/api/export')).status()).toBe(401)
  await page.goto('/')
  await page.getByLabel('Chave de acesso local').fill(process.env.HIRS_E2E_ACCESS!)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
  expect((await page.request.get('/api/export')).status()).toBe(200)
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Acesso ao HIRS Ultra' })).toBeVisible()
  expect((await page.request.get('/api/export')).status()).toBe(401)
})
