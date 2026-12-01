import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file:///home/claude/game/dist/index.html'); await pg.click('#btnNew')
        shots = {'rebut':False,'table':False}
        # 1일차 장민구 고르고 반박 일부러 2번 틀리기 → 석방·살인 → 흔적 2 → F-B01 표
        for i in range(3000):
            if await pg.locator('#card.ending').count(): break
            if await pg.locator('#paperWrap:not(.hidden)').count(): await pg.click('#paperWrap')
            elif await pg.locator('#card.chapter').count(): await pg.click('#card')
            elif await pg.locator('table.board').count() and not shots['table']:
                await pg.wait_for_timeout(3000); await pg.screenshot(path='/tmp/t_table.png'); shots['table']=True; await pg.keyboard.press('Enter')
            elif await pg.locator('.askHead', has_text='깨뜨릴').count():
                if not shots['rebut']: await pg.screenshot(path='/tmp/t_rebut.png'); shots['rebut']=True
                texts = await pg.locator('.opt:not([disabled])').all_inner_texts()
                k = next((j for j,t in enumerate(texts) if t in ('중복 계약서','조서에 없는 은신처')), 0)
                await pg.locator('.opt:not([disabled])').nth(k).click()
            elif await pg.locator('.match').count():
                for j,v in enumerate(['0','2','4','6']): await pg.select_option(f'[name=p{j}]', v)
                await pg.click('.match button')
            elif await pg.locator('.answer input').count():
                await pg.fill('.answer input','23:42'); await pg.click('.answer button')
            elif await pg.locator('.opt:not([disabled])').count():
                texts = await pg.locator('.opt:not([disabled])').all_inner_texts()
                k = next((j for j,t in enumerate(texts) if any(x in t for x in ['장민구','공인중개','피해자 모임','은행','알리바이','자수'])), 0)
                await pg.locator('.opt:not([disabled])').nth(k).click()
            else: await pg.keyboard.press('Enter')
            await pg.wait_for_timeout(15)
        await pg.screenshot(path='/tmp/t_end.png'); print('errors', errs, shots)
        await b.close()
asyncio.run(main())
