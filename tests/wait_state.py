"""Poll in the test process so page timers never evaluate JavaScript strings."""
from time import monotonic

from playwright.sync_api import Error


def navigated(error):
    # Update and profile tests can replace the document between two reads.
    return any(text in str(error) for text in ('Execution context was destroyed',
                                               'Cannot find context with specified id'))


def wait_state(page, expression, *, arg=None, polling=50, timeout=30000):
    deadline = monotonic() + timeout / 1000
    while monotonic() < deadline:
        try:
            if page.evaluate(expression, arg):
                return
        except Error as error:
            if not navigated(error):
                raise
        page.wait_for_timeout(polling)
    raise TimeoutError(f'Page condition timed out: {expression}')


async def wait_state_async(page, expression, *, arg=None, polling=50, timeout=30000):
    deadline = monotonic() + timeout / 1000
    while monotonic() < deadline:
        try:
            if await page.evaluate(expression, arg):
                return
        except Error as error:
            if not navigated(error):
                raise
        await page.wait_for_timeout(polling)
    raise TimeoutError(f'Page condition timed out: {expression}')
