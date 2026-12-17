"""Offline entry-point checks. Requires Python Playwright and Chromium."""
import argparse
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--file", default=str(Path(__file__).resolve().parents[1] / "Vault-Vernier.html"))
parser.add_argument("--screenshot")
parser.add_argument("--mobile-screenshot")
opts = parser.parse_args()
url = Path(opts.file).resolve().as_uri()
checks = 0
def check(condition, value=""):
    global checks
    checks += 1
    assert condition, value

with sync_playwright() as pw:
    launch = {"headless": True, "args": ["--no-sandbox"]}
    if os.getenv("CHROMIUM"):
        launch["executable_path"] = os.environ["CHROMIUM"]
    browser = pw.chromium.launch(**launch)
    context = browser.new_context(offline=True, viewport={"width":1370,"height":920}, accept_downloads=True)
    external, errors = [], []
    context.route("http*://**", lambda r: (external.append(r.request.url), r.abort()))
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    get = lambda alias: page.locator("#"+alias)
    result = lambda: get("result").inner_text().strip()
    choose = lambda mode: page.locator('label:has(input[name=operation][value="'+mode+'"])').click()
    preset = lambda name: page.locator('button[data-preset="'+name+'"]').click()
    units = lambda mode: page.locator('label:has(input[name=units][value="'+mode+'"])').click()
    check(result()=="4 shares",result())
    check("60 / 160" in get("fraction").inner_text())
    check(get("slice-text").inner_text()=="Fractional raw unit discarded")
    check(get("plot").locator(".plot-step").count()==1)
    check(get("ticks").locator("button").count()==9)
    if opts.screenshot:
        page.screenshot(path=opts.screenshot,full_page=True)
    choose("withdraw")
    check(result()=="5 shares",result())
    check(get("direction").inner_text()=="↗ Round up")
    check(get("slice-text").inner_text()=="Rounded to the next raw unit")
    choose("mint")
    check(result()=="12 assets",result())
    choose("redeem")
    check(result()=="11 assets",result())
    get("amount").fill("9")
    check(result()=="14 assets",result())
    choose("deposit")
    check(get("amount").input_value()=="7")
    choose("redeem")
    check(get("amount").input_value()=="9")
    preset("steps")
    get("plus").click()
    check(get("amount").input_value()=="8")
    check(result()=="5 shares" and "Exact integer" in get("fraction").inner_text())
    get("amount").press("ArrowDown")
    check(result()=="4 shares")
    nearest = get("ticks").locator('button[data-raw="6"]')
    nearest.focus()
    page.keyboard.press("Enter")
    check(get("amount").input_value()=="6" and result()=="3 shares")
    check(page.evaluate("document.activeElement.dataset.raw")=="6")
    get("amount").fill("1")
    check(result()=="0 shares" and "Positive input" in get("slice-text").inner_text())
    get("minus").click()
    check(get("minus").is_disabled() and result()=="0 shares")
    get("amount").fill("1e3")
    check(get("amount").get_attribute("aria-invalid")=="true")
    check(get("download").is_disabled() and get("scope").is_hidden() and result()=="—")
    units("raw")
    check(get("tokens").is_checked() and get("amount").input_value()=="1e3")
    get("amount").fill("7")
    check(get("problem").is_hidden() and result()=="4 shares")
    preset("decimals")
    check(result()=="419.384181355932203389 shares",result())
    check(get("amount").input_value()=="742.310001")
    units("raw")
    check(get("amount").input_value()=="742310001" and get("assets").input_value()=="17700000000")
    check(result()=="419.384181355932203389 shares",result())
    get("plus").click()
    check(get("amount").input_value()=="742310002")
    units("tokens")
    check(get("amount").input_value()=="742.310002")
    with page.expect_download() as caught:
        get("download").click()
    dl=caught.value
    fixture=Path(dl.path()).read_bytes()
    check(dl.suggested_filename=="vault-vernier-deposit.json")
    f=json.loads(fixture)
    expect=str((742310002*10000000000000000000000)//17700000000)
    check(f["amountRaw"]=="742310002" and f["expected"]["result"]==expect,f)
    preset("empty")
    check(get("share-digits").input_value()=="9")
    check(get("share-digits").get_attribute("readonly") is not None)
    check(result()=="1.75 shares" and "1750000000" in get("result-raw").inner_text())
    get("offset").fill("4")
    check(get("share-digits").input_value()=="10")
    get("offset").fill("19")
    check(get("offset").get_attribute("aria-invalid")=="true" and get("download").is_disabled())
    get("open-file").set_input_files({"name":"check.json","mimeType":"application/json","buffer":fixture})
    page.wait_for_function("document.getElementById('file-status').textContent.includes('verified')")
    check(get("raw").is_checked() and get("amount").input_value()=="742310002")
    check(get("result-raw").inner_text().split()[0]==expect)
    f["expected"]["result"]="0"
    get("open-file").set_input_files({"name":"tampered.json","mimeType":"application/json","buffer":json.dumps(f).encode()})
    page.wait_for_function("document.getElementById('file-status').textContent.includes('disagrees')")
    check(get("result-raw").inner_text().split()[0]==expect)
    get("open-file").set_input_files({"name":"invalid.json","mimeType":"application/json","buffer":b'{hello'})
    page.wait_for_function("document.getElementById('file-status').textContent.includes('Nothing was imported')")
    check(get("amount").input_value()=="742310002")
    get("assets").fill("0")
    check("nonzero" in get("problem").inner_text() and get("scope").is_hidden())
    get("assets").fill("1")
    get("shares").fill(str(2**256-1))
    get("amount").fill("2")
    check(result()=="Out of range" and "exceeds uint256" in get("problem").inner_text())
    check(str(2*(2**256-1)) in get("result-raw").inner_text())
    get("amount").fill(str(2**256-1))
    check(get("plus").is_disabled())
    check(get("ticks").locator("button").last.get_attribute("data-raw")==str(2**256-1))
    get("model").select_option("oz")
    check("virtual reserves exceeds uint256" in get("problem").inner_text())
    get("reset").click()
    check(result()=="4 shares")
    axe = os.getenv("AXE_JS")
    if axe:
        page.add_script_tag(content=Path(axe).read_text())
    widths=[320,350,375,390,420,600,659,660,661,710,850,851,1024,1280,1370,1600]
    for w in widths:
        page.set_viewport_size({"width":w,"height":920})
        for op in ["deposit","withdraw"]:
            choose(op)
            metrics=page.evaluate("""() => ({
                html: document.documentElement.scrollWidth, inner: innerWidth,
                focusable: [...document.querySelectorAll('.ticks button')].every(e=>e.getBoundingClientRect().width>=23),
                chart: document.getElementById('plot').getBoundingClientRect().width
            })""")
            check(metrics["html"]==metrics["inner"], (w,op,metrics))
            check(metrics["focusable"] and metrics["chart"] > 250, (w,op,metrics))
        if axe and w in [320,390,661,1024,1370]:
            violations=page.evaluate("async () => (await axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
            check(not violations, (w,violations))
    choose("deposit")
    if opts.mobile_screenshot:
        page.set_viewport_size({"width":390,"height":844})
        page.screenshot(path=opts.mobile_screenshot,full_page=True)
    touch_context=browser.new_context(offline=True,viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    touch=touch_context.new_page()
    touch.goto(url)
    touch.locator('label:has(input[value="withdraw"])').tap()
    check(touch.locator("#result").inner_text()=="5 shares")
    touch.locator("#plus").tap()
    check(touch.locator("#result").inner_text()=="5 shares" and touch.locator("#amount").input_value()=="8")
    check(not external,external)
    check(not errors,errors)
    browser.close()
print(f"{checks} offline Chromium assertions; no external requests or page errors")
