import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("../miniapp/redesign/img-pack.js", import.meta.url), "utf8");
const width = 720;
const restored = "data:image/png;base64,reframed";

function photo(height, isVisible, options = {}) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (isVisible(x, y)) data[(y * width + x) * 4 + 3] = 240;
    }
  }
  let onLoad;
  const draws = [];
  const document = {
    addEventListener(name, listener, capture) {
      assert.equal(name, "load");
      assert.equal(capture, true);
      onLoad = listener;
    },
    createElement() {
      return {
        getContext() {
          return {
            drawImage(image, ...coordinates) { draws.push(coordinates); },
            getImageData() { return { data }; },
            clearRect() {},
          };
        },
        toDataURL() { return restored; },
      };
    },
  };
  const image = {
    src: "data:image/png;base64,stored",
    naturalWidth: width,
    naturalHeight: height,
    matches: () => true,
    ...options,
  };
  runInNewContext(script, { document, window: {} });
  const load = () => onLoad({ target: image });
  load();
  return { image, draws, load };
}

test("a saved PNG with horizontal letterboxing is reframed without changing its aspect ratio", () => {
  const { image, draws, load } = photo(480, (x, y) => y >= 60 && y < 420);
  assert.equal(image.src, restored);
  assert.deepEqual(draws, [[0, 0], [90, 60, 540, 360, 0, 0, 720, 480]]);
  load();
  assert.equal(draws.length, 2);
});

test("a wide cover with legacy vertical bars fills its cover frame", () => {
  const { image, draws } = photo(324, (x) => x >= 40 && x < 680);
  assert.equal(image.src, restored);
  assert.deepEqual(draws, [[0, 0], [40, 18, 640, 288, 0, 0, 720, 324]]);
});

test("only legacy rectangular exercise photos are reframed", () => {
  const cutout = photo(480, (x, y) => x >= 220 && x < 480 && y >= 100 && y < 380);
  const fullFrame = photo(480, () => true);
  const unrelated = photo(480, (x, y) => y >= 60 && y < 420, { matches: () => false });
  for (const { image } of [cutout, fullFrame, unrelated]) {
    assert.equal(image.src, "data:image/png;base64,stored");
  }
  assert.deepEqual(unrelated.draws, []);
});
