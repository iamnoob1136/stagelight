import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial

from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError


ROOT = Path(__file__).resolve().parents[1]
BASE_LYRICS = {
    "id": 987654,
    "trackName": "GULAAB",
    "artistName": "AMR8, Praagya",
    "duration": 229,
    "plainLyrics": "First smoke lyric line\nSecond smoke lyric line",
    "syncedLyrics": "[00:00.50]First smoke lyric line\n[00:04.00]Second smoke lyric line",
    "lyricsfile": None,
    "hasWordSync": False,
}
BASE_ZEHER_LYRICS = {
    "id": 987655,
    "trackName": "Zeher",
    "artistName": "Praagya",
    "duration": 187,
    "plainLyrics": "A synthetic test line\nA second synthetic test line",
    "syncedLyrics": "[00:00.50]A synthetic test line\n[00:04.00]A second synthetic test line",
    "lyricsfile": None,
    "hasWordSync": False,
}


def lyric_fixture(url):
    return BASE_ZEHER_LYRICS if "track_name=zeher" in url.lower() else BASE_LYRICS
MOCK_YOUTUBE_API = r"""
(() => {
  const media = window.__stagelightMockMedia = {
    time: 1.0,
    duration: 229,
    state: 2,
    videoId: null
  };
  class MockPlayer {
    constructor(host, options) {
      this.host = host;
      this.options = options;
      media.videoId = options.videoId;
      window.__stagelightMockPlayer = this;
      setTimeout(() => {
        if (options.events && options.events.onReady) options.events.onReady({ target: this });
      }, 30);
    }
    getCurrentTime() { return media.time; }
    getDuration() { return media.duration; }
    getPlayerState() { return media.state; }
    playVideo() { media.state = 1; }
    pauseVideo() { media.state = 2; }
    seekTo(time) { media.time = Number(time) || 0; }
    destroy() {}
  }
  window.YT = { Player: MockPlayer };
  if (typeof window.onYouTubeIframeAPIReady === "function") {
    window.onYouTubeIframeAPIReady();
  }
})();
"""


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server():
    handler = partial(QuietHandler, directory=str(ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{server.server_port}/"


def install_routes(page):
    def youtube(route):
        route.fulfill(
            status=200,
            content_type="application/javascript",
            body=MOCK_YOUTUBE_API,
        )

    def lrclib(route):
        route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps([lyric_fixture(route.request.url)]),
            headers={"access-control-allow-origin": "*"},
        )

    # The production app still executes its own YouTube and lyric integration
    # code; only external providers are deterministic test doubles.
    page.route("https://www.youtube.com/iframe_api", youtube)
    page.route("https://lrclib.net/api/get?**", lambda route: route.fulfill(
        status=200,
        content_type="application/json",
        body=json.dumps(lyric_fixture(route.request.url)),
        headers={"access-control-allow-origin": "*"},
    ))
    page.route("https://lrclib.net/api/search?**", lrclib)
    page.route("https://i.ytimg.com/**", lambda route: route.abort())


def wait_for_player(page):
    page.wait_for_function(
        """() => window.__stage
          && window.__stage.ytReady
          && window.__stage.started
          && window.__stage.scene
          && window.__stage.lyricDocument
          && window.__stage.lines.length > 0""",
        timeout=15000,
    )


def desktop_smoke(browser, base_url):
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    # Reproduce a browser that previously saved the phone-style 9:16 layout.
    context.add_init_script(
        "if (location.hostname === '127.0.0.1') localStorage.setItem('ls_ratio', '916');"
    )
    page = context.new_page()
    page_errors = []
    page.on("pageerror", lambda error: page_errors.append(str(error)))
    install_routes(page)

    response = page.goto(base_url, wait_until="domcontentloaded")
    assert response and response.status == 200, "The library page did not load."
    assert page.locator("#btnRatio").text_content() == "16:9", "A saved phone portrait ratio was not corrected on desktop."
    assert not page.locator("#stage").evaluate("(node) => node.classList.contains('ratio-916')"), "Laptop stage incorrectly restored the saved 9:16 layout."
    page.wait_for_selector('.card[aria-label*="GULAAB"]', timeout=10000)

    # Save / library flow.
    card = page.locator('.card').filter(has_text="GULAAB").first
    card.locator(".save-toggle").click()
    page.locator("#navLibrary").click()
    assert page.locator('.card').filter(has_text="GULAAB").count() == 1, "Saved song was not shown in Your library."
    page.locator("#navDiscover").click()

    # Launch the real Player with a deterministic mocked YouTube API.
    page.locator('.card').filter(has_text="GULAAB").first.locator(".play").click()
    wait_for_player(page)
    page.wait_for_function("() => window.__stage.scene?.name === 'Karaoke · Cinematic' && window.__stage.scene.minimal === true")
    page.wait_for_function(
        "() => document.querySelector('#syncQuality')?.dataset.quality === 'line'",
        timeout=10000,
    )
    try:
        page.wait_for_function(
            "() => window.__stage.cur >= 0 && [...document.querySelectorAll('#line .w')].map(node => node.textContent).join(' ') === 'First smoke lyric line'",
            timeout=10000,
        )
    except PlaywrightTimeoutError as error:
        diagnostics = page.evaluate("""() => {
          const state = window.__stage;
          return {
            mode: state?.mode,
            started: state?.started,
            ytReady: state?.ytReady,
            currentTime: state?.yt?.getCurrentTime?.(),
            offset: state?.offset,
            activeLine: state?.cur,
            style: state?.style,
            timingQuality: state?.lyricDocument?.timing,
            lines: state?.lines?.slice(0, 3).map(line => ({
              time: line.time, end: line.end, hasStart: line.hasStart,
              text: line.text, words: line.words?.map(word => ({ text: word.text, t: word.t, hasStart: word.hasStart }))
            })),
            renderedWords: [...(document.querySelectorAll('#line .w') || [])].map(node => node.textContent),
            renderedHtml: document.querySelector('#line')?.innerHTML,
            syncLabel: document.querySelector('#syncQuality')?.textContent,
            status: document.querySelector('#status')?.textContent
          };
        }""")
        raise AssertionError("Lyric display diagnostic: " + json.dumps(diagnostics)) from error

    assert page.locator("#stage").is_visible(), "Player stage did not open."
    assert page.locator("#lyricLive").get_attribute("aria-live") == "polite", "Canvas lyrics are missing their accessible text mirror."
    assert "First smoke lyric line" in page.locator("#lyricLive").text_content(), "Accessible lyric mirror did not update with the active line."
    assert page.locator("#scene").evaluate("(canvas) => canvas.classList.contains('on')"), "Cinematic canvas did not activate."
    scene_info = page.locator("#scene").evaluate("""canvas => {
      const ctx = canvas.getContext('2d');
      const sample = ctx.getImageData(
        Math.floor(canvas.width * 0.5),
        Math.floor(canvas.height * 0.5),
        1, 1
      ).data;
      return { width: canvas.width, height: canvas.height, sample: [...sample] };
    }""")
    assert scene_info["width"] > 0 and scene_info["height"] > 0, "Canvas has no render size."
    assert any(scene_info["sample"]), "Canvas centre is fully transparent; no scene frame was rendered."
    assert page.locator("#syncQuality").get_attribute("data-quality") == "line", "Line sync was classified incorrectly."
    assert "GULAAB" in page.title(), "Document title did not update to the active song."

    # Studio edits alternate scripts without changing source words or timestamps.
    page.locator("#btnSettings").click()
    page.locator("#lyricScript").select_option("hinglish")
    page.wait_for_function("() => window.__stage.displayScript === 'hinglish'")
    page.locator("#btnLyricEditor").wait_for(timeout=5000)
    page.locator("#btnLyricEditor").click()
    page.wait_for_selector("#lyricEditor.open")
    page.locator("#leHinglishText").fill("Pehla")
    page.locator("#leDevanagariText").fill("पहला")
    page.locator("#leApply").click()
    page.wait_for_function(
        "() => window.__stage.lyricDocument.lines[0].words[0].representations?.hinglish?.text === 'Pehla'"
    )
    assert page.locator("#syncQuality").get_attribute("data-quality") == "line", "Adding a script changed the source timing quality."
    page.locator("#lyricScript").select_option("hinglish")
    page.wait_for_function("() => document.querySelector('#line .w')?.textContent === 'Pehla'")
    page.locator("#lyricScript").select_option("devanagari")
    page.wait_for_function("() => document.querySelector('#line .w')?.textContent === 'पहला'")
    page.locator("#lyricScript").select_option("original")
    page.wait_for_function("() => document.querySelector('#line .w')?.textContent === 'First'")
    assert page.evaluate("""() => Object.values(JSON.parse(localStorage.getItem('ls_lyric_edits_v1') || '{}'))
      .some(edit => edit.lines?.[0]?.words?.[0]?.representations?.devanagari?.text === 'पहला')"""), "Studio alternate script edits were not saved locally."
    page.locator("#leClose").click()
    page.locator("#btnCloseSettings").click()

    # Exercise play / pause against the mocked provider.
    page.locator("#btnPlay").click()
    page.wait_for_function("() => window.__stagelightMockMedia.state === 2")
    page.locator("#btnPlay").click()
    page.wait_for_function("() => window.__stagelightMockMedia.state === 1")

    # Progress scrubbing must call the provider's seek method.
    progress = page.locator("#progress")
    bounds = progress.bounding_box()
    assert bounds and bounds["width"] > 10, "Progress bar is not available for seeking."
    page.mouse.click(bounds["x"] + bounds["width"] * 0.65, bounds["y"] + max(1, bounds["height"] / 2))
    page.wait_for_function("() => window.__stagelightMockMedia.time > 100")
    seek_time = page.evaluate("window.__stagelightMockMedia.time")
    assert 140 < seek_time < 160, f"Seek target was unexpected: {seek_time}"

    # 16:9 / 9:16 switching and return-to-library.
    page.locator("#btnSettings").click()
    page.locator("#btnRatio").click()
    assert page.locator("#stage").evaluate("(node) => node.classList.contains('ratio-916')"), "9:16 ratio did not activate."
    page.locator("#btnRatio").click()
    assert page.locator("#stage").evaluate("(node) => node.classList.contains('ratio-16')"), "16:9 ratio did not restore."
    page.locator("#btnLibrary").click()
    assert page.locator("#library").is_visible(), "Back to library did not work."
    assert page.evaluate("window.__stage.recentSongs.some(song => song.id === 'gulaab')"), "Recently played song was not recorded."

    # Song-specific Zeher scene: verify the correct scene loads and its custom controls affect rendering state.
    zeher_card = page.locator('.card').filter(has_text="Zeher").first
    assert zeher_card.count() == 1, "Zeher was not added to Discover."
    zeher_card.locator(".play").click()
    wait_for_player(page)
    page.wait_for_function("() => window.__stage.scene?.name === 'ZEHER · Lyric Cinema'")
    assert page.locator("#syncQuality").get_attribute("data-quality") == "line", "Zeher line timing fixture was not loaded."
    assert page.evaluate("window.__stage.lines[1]?.text === 'A second synthetic test line'"), "The next lyric line was not retained for the sing-along preview."
    assert page.locator("#zeherControls").count() == 0, "Song-specific controls should not clutter the shared player."
    page.wait_for_function("""() => {
      const canvas = document.querySelector('#scene');
      const ctx = canvas?.getContext('2d');
      if (!ctx || !canvas.width || !canvas.height) return false;
      const pixels = ctx.getImageData(Math.floor(canvas.width * .5), Math.floor(canvas.height * .5), 8, 8).data;
      return pixels.some((value, index) => index % 4 !== 3 && value > 20);
    }""")

    # A stale saved/recent record without scene metadata must be rehydrated from the catalogue.
    page.locator("#btnSettings").click()
    page.locator("#btnLibrary").click()
    page.evaluate("""() => {
      const song = window.__stage.starterSongs.find(item => item.id === 'zeher');
      const stale = { id: song.id, title: song.title, artist: song.artist, videoId: song.videoId, duration: song.duration };
      window.__stage.recentSongs = [stale];
      localStorage.setItem('stagelight.recent.v1', JSON.stringify([stale]));
    }""")
    page.locator("#navRecent").click()
    page.locator('.card').filter(has_text="Zeher").first.click()
    wait_for_player(page)
    page.wait_for_function("() => window.__stage.scene?.name === 'ZEHER · Lyric Cinema'")
    assert page.evaluate("window.__stage.song.scene === 'scenes/zeher.js'"), "Stale recent track did not recover Zeher's custom scene."
    page.locator("#btnSettings").click()
    page.locator("#btnLibrary").click()
    # Returning from playback preserves the previous Recent view; switch back to
    # Discover explicitly before asserting that a catalogue-only track is visible.
    page.locator("#navDiscover").click()

    # W.A.S.P. uses its own restrained flame-poster treatment within the same lyric renderer.
    wasp_card = page.locator('.card').filter(has_text="I Wanna Be Somebody").first
    assert wasp_card.count() == 1, "W.A.S.P. was not added to Discover."
    wasp_card.click()
    wait_for_player(page)
    page.wait_for_function("() => window.__stage.scene?.name === 'Karaoke · Cinematic' && window.__stage.song?.visualTheme === 'wasp'")
    assert page.locator("#stage").is_visible(), "W.A.S.P. visual stage did not open."

    assert not page_errors, "Uncaught browser errors: " + "; ".join(page_errors)
    context.close()
    return {"scene": scene_info, "seek_time": seek_time, "page_errors": page_errors}


def mobile_smoke(browser, base_url):
    context = browser.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=2,
        is_mobile=True,
        has_touch=True,
    )
    page = context.new_page()
    page_errors = []
    page.on("pageerror", lambda error: page_errors.append(str(error)))
    install_routes(page)
    response = page.goto(base_url, wait_until="domcontentloaded")
    assert response and response.status == 200, "Mobile library page did not load."
    page.wait_for_selector('.card[aria-label*="GULAAB"]', timeout=10000)
    page.locator('.card').filter(has_text="GULAAB").first.locator(".play").click()
    wait_for_player(page)

    dimensions = page.evaluate("""() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      frame: document.querySelector('#frame').getBoundingClientRect().width,
      canvasWidth: document.querySelector('#scene').width,
      canvasHeight: document.querySelector('#scene').height
    })""")
    assert dimensions["frame"] > 0 and dimensions["canvasWidth"] > 0 and dimensions["canvasHeight"] > 0, "Mobile canvas did not initialise."
    assert dimensions["document"] <= dimensions["viewport"] + 1, f"Horizontal overflow on mobile: {dimensions}"
    assert not page_errors, "Mobile browser errors: " + "; ".join(page_errors)
    context.close()
    return {"dimensions": dimensions, "page_errors": page_errors}


def main():
    server, base_url = start_server()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True, args=["--no-sandbox"])
            desktop = desktop_smoke(browser, base_url)
            mobile = mobile_smoke(browser, base_url)
            browser.close()
        print("Browser smoke tests passed.")
        print(json.dumps({"desktop": desktop, "mobile": mobile}, indent=2))
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
