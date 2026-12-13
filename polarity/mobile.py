"""Optional development test. Run against an isolated practice server."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    page = browser.new_page(viewport={'width': 320, 'height': 640}, permissions=[])
    cdp = page.context.new_cdp_session(page)
    cdp.send('Network.enable')
    cdp.send('Network.emulateNetworkConditions', dict(
        offline=False, latency=50, downloadThroughput=64000, uploadThroughput=32000))
    page.set_default_timeout(5000)
    page.goto('http://127.0.0.1:4782')
    page.fill('input', os.environ['POLARITY_TOKENS'].split(',')[0])
    def click(name):
        page.get_by_text(name, exact=True).first.click()
    click('Unlock dashboard')
    click('Prepare interview')
    page.check('#consent')
    click('Begin')
    click('Simplify')
    page.wait_for_selector('#hint:not(:empty)')
    click('Save & exit')
    page.locator('.answer').first.click()
    for i in range(1, 21):
        page.wait_for_selector(f'progress[value="{i}"]', state='attached')
        assert page.evaluate('document.body.scrollWidth <= innerWidth')
        page.locator('.answer').first.click()
    click('Finalize')
    page.wait_for_selector('h1:has-text("correct")')
    assert page.evaluate('document.querySelector("video").srcObject === null')
    print('Mobile practice passed')
    browser.close()
