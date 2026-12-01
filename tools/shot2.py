import asyncio
from playwright.async_api import async_playwright
async def drive(pg, until, limit=600, prefer=None):
    for i in range(limit):
        if await until(): return True
        if await pg.locator('#paperWrap:not(.hidden)').count(): await pg.click('#paperWrap')
        elif await pg.locator('#card.chapter').count(): await pg.click('#card')
        elif await pg.locator('.opt:not([disabled])').count():
            opts = pg.locator('.opt:not([disabled])'); k = 0
            if prefer:
                texts = await opts.all_inner_texts()
                for j,t in enumerate(texts):
                    if any(x in t for x in prefer): k=j; break
            await opts.nth(k).click()
        elif await pg.locator('.answer input').count():
            await pg.fill('.answer input','상철'); await pg.click('.answer button')
        else: await pg.keyboard.press('Enter')
        await pg.wait_for_timeout(25)
    return False
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for vw,vh,tag in [(1280,720,'d'),(390,844,'m')]:
            pg = await b.new_page(viewport={'width':vw,'height':vh})
            errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('file:///home/claude/game/dist/index.html')
            await pg.click('#btnNew')
            await drive(pg, lambda: pg.locator('#paperWrap:not(.hidden) #paper.ledger').count())
            await pg.wait_for_timeout(1000); await pg.screenshot(path=f'/tmp/{tag}_note.png')
            await drive(pg, lambda: pg.locator('#panel.asking .opt').count() and pg.get_by_text('남은 방문').count(), prefer=['차정훈을'])
            await pg.screenshot(path=f'/tmp/{tag}_hub.png')
            await drive(pg, lambda: pg.get_by_text('이 말을 깨뜨릴').count(), prefer=['병원','정비소','본사','돌아선다'])
            await pg.wait_for_timeout(300); await pg.screenshot(path=f'/tmp/{tag}_rebut.png')
            await pg.click('#btnNotebook'); await pg.wait_for_timeout(200); await pg.screenshot(path=f'/tmp/{tag}_notebook.png')
            print(tag, 'errors', errs)
        await b.close()
asyncio.run(main())
