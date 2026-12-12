"""Builds an HTML/CSS/JS task into one page and runs its checks in headless Chromium (needs playwright)."""
import re

CSP = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'unsafe-eval'; img-src data:\">"

def build_page(files):
    """same rules as src/pages/simulator/web.js"""
    html = files.get("index.html", "")
    def css(m):
        name = m.group(1).removeprefix("./")
        return f"<style>{files[name]}</style>" if name in files else ""
    def js(m):
        name = m.group(1).removeprefix("./")
        return "<script>" + files[name].replace("</script", "<\\/script") + "</script>" if name in files else ""
    html = re.sub(r"<link\b[^>]*?href=[\"']([^\"']+\.css)[\"'][^>]*>", css, html, flags=re.I)
    html = re.sub(r"<script\b[^>]*?src=[\"']([^\"']+\.js)[\"'][^>]*>\s*</script>", js, html, flags=re.I)
    return CSP + html

def run_page(files, checks):
    """returns '' when every check passes, else the reason"""
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            page = browser.new_page(viewport={"width": 1000, "height": 700})
            page.set_default_timeout(10000)
            page.route("**/*", lambda route: route.abort())
            page.set_content(build_page(files), wait_until="load")
            failed = [c["fail"] for c in checks
                      if not page.evaluate("t => { try { return !!(0, eval)(t); } catch (e) { return false; } }", c["test"])]
        finally:
            browser.close()
    return "; ".join(failed)
