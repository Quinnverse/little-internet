// Shared first-visit flow for QA scripts after the V5.7 three-step move-in.
// Keeps the old scripts honest: they now walk the same door a person does.
export async function moveIn(page, { name = 'Probe', house = 'cabin', slug = null, enterDoor = true } = {}) {
  const clickText = async (selector, re) => {
    const ok = await page.evaluate(
      ({ selector, source }) => {
        const rx = new RegExp(source, 'i')
        const el = [...document.querySelectorAll(selector)].find((b) => rx.test(b.textContent ?? ''))
        if (!el) return false
        el.click()
        return true
      },
      { selector, source: re.source },
    )
    if (!ok) throw new Error(`moveIn: no ${selector} matching ${re}`)
    await page.waitForTimeout(280)
  }

  if (await page.locator('.story').count()) {
    await page.evaluate(() => document.querySelector('.story-skip')?.click())
    await page.waitForTimeout(650)
  }
  await page.waitForSelector('.setup input', { timeout: 30000 })
  await page.locator('.setup input').first().fill(name)
  await clickText('.setup-nav .btn', /下一步|next/)
  await page.evaluate(() => document.querySelector('.kit-card')?.click())
  await clickText('.setup-nav .btn', /下一步|next/)
  await clickText('.home-card', house === 'villa' ? /别墅|villa/ : /木屋|cabin/)
  if (slug) {
    // The address lives under "more options" on the last step; claiming a unique one
    // matters on a shared test server.
    await page.evaluate(() => {
      const d = document.querySelector('.more-opts')
      if (d) d.open = true
    })
    await page.waitForTimeout(120)
    const input = page.locator('.more-opts input').first()
    if (await input.count()) {
      await input.fill(slug)
      await page.waitForTimeout(180)
    }
  }
  await page.evaluate(() => document.querySelector('.movein-start')?.click())
  await page.waitForSelector('.arrival-panel', { timeout: 30000 })
  if (!enterDoor) return
  await page.evaluate(() => document.querySelector('.arrival-enter')?.click())
  await page.waitForSelector('button.hotspot', { timeout: 60000 })
  await page.waitForTimeout(500)
  if (await page.locator('.bb-close').count()) await page.locator('.bb-close').click({ timeout: 3000 }).catch(() => {})
}
