// The tests run without a browser, so materials paint their textures on a canvas that draws
// nothing; tests that build 3D pieces import this first, and check only shapes and positions.

const blankImage = (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4), width, height });
const blankContext: unknown = new Proxy(
  {},
  {
    get: (_target, name) =>
      name === 'getImageData'
        ? (_x: number, _y: number, width: number, height: number) => blankImage(width, height)
        : name === 'createImageData'
          ? (width: number, height: number) => blankImage(width, height)
          : () => ({ addColorStop: () => undefined }),
    set: () => true,
  },
);

globalThis.document ??= {
  createElement: () => ({ width: 0, height: 0, getContext: () => blankContext }),
} as unknown as Document;
