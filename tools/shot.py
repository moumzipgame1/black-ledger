import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto('file:///home/claude/game/src/index.html')
        await pg.wait_for_timeout(400); await pg.screenshot(path='/tmp/s0_title.png')
        await pg.click('#btnNew'); await pg.wait_for_timeout(1300); await pg.screenshot(path='/tmp/s1_chapter.png')
        await pg.click('#card'); await pg.wait_for_timeout(2500); await pg.screenshot(path='/tmp/s2_text.png')
        # advance to first choice
        for i in range(30):
            if await pg.locator('.opt').count(): break
            await pg.keyboard.press('Enter'); await pg.wait_for_timeout(60)
        await pg.screenshot(path='/tmp/s3_choice.png')
        # go to P-04c note
        for i in range(200):
            if await pg.locator('#paperWrap:not(.hidden)').count(): break
            if await pg.locator('.opt').count(): await pg.locator('.opt').first.click()
            elif await pg.locator('#card:not(.hidden)').count(): await pg.click('#card')
            else: await pg.keyboard.press('Enter')
            await pg.wait_for_timeout(40)
        await pg.wait_for_timeout(1200); await pg.screenshot(path='/tmp/s4_note.png')
        print('errors', errs[:5])
        await b.close()
asyncio.run(main())
