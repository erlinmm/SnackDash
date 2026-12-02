"""Startup assertions shared by browser tests, including frozen game RAF."""
import json

def wait_for_startup(page, timeout=90000, expect_error=False):
    """Use timer polling: game regression tests intentionally disable RAF."""
    def diagnostics():
        return page.evaluate("""() => ({
            startup: window.SnackDashStartup?.stats() ?? null,
            assets: document.documentElement.dataset.tokyoAssets ?? null,
            message: document.querySelector('#startupStatus,#status')?.textContent ?? null,
            races: document.querySelectorAll('#levelGrid button').length
        })""")
    try:
        page.wait_for_function("""() => {
            const phase = window.SnackDashStartup?.stats().phase;
            const assets = document.documentElement.dataset.tokyoAssets;
            return phase === 'ready' || phase === 'error' ||
                assets === 'ready' || assets === 'error';
        }""", polling=100, timeout=timeout)
    except Exception as e:
        raise AssertionError("Startup did not reach a terminal state: " +
                             json.dumps(diagnostics(), ensure_ascii=False)) from e
    info = diagnostics()
    actual = (info["startup"] or {}).get("phase", info["assets"])
    expected = "error" if expect_error else "ready"
    assert actual == expected, json.dumps(info, ensure_ascii=False)
    return info["startup"]
