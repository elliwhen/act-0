import { describe, expect, it } from 'vitest';
import { memoryStorage } from './memoryStorage';
import { changeStageType, emptyScene, loadScene, saveScene, stageDims } from './scene';
import {
  backWall,
  coverCrop,
  MAX_MEDIA_BYTES,
  mediaKindOf,
  projectionSurface,
  stageHasScreen,
  WALL_HEIGHT,
  wholeFit,
} from './screen';

describe('mediaKindOf', () => {
  it('accepts pictures and videos', () => {
    expect(mediaKindOf({ name: 'set.jpg', type: 'image/jpeg', size: 1000 })).toBe('image');
    expect(mediaKindOf({ name: 'storm.mp4', type: 'video/mp4', size: 1000 })).toBe('video');
  });

  it('explains why other files or huge ones are refused', () => {
    expect(mediaKindOf({ name: 'script.pdf', type: 'application/pdf', size: 1000 })).toEqual({
      error: '"script.pdf" isn\'t a picture or a video, so it can\'t be projected.',
    });
    expect(mediaKindOf({ name: 'big.mov', type: 'video/quicktime', size: MAX_MEDIA_BYTES + 1 })).toMatchObject({
      error: expect.stringContaining('too big'),
    });
  });
});

describe('projection on the back wall', () => {
  const dims = stageDims(emptyScene('endOn'));

  it('covers the back wall above the deck, just in front of it', () => {
    const surface = projectionSurface('endOn', dims)!;
    const wall = backWall('endOn', dims)!;
    expect(surface.width).toBe(wall.width);
    expect(surface.z).toBeGreaterThan(wall.z);
    expect(surface.z).toBeLessThan(-dims.depth / 2);
    // Its bottom edge is at deck height, so the raised deck doesn't hide the picture's bottom.
    expect(surface.y - surface.height / 2).toBeCloseTo(dims.floorHeight);
    expect(surface.y + surface.height / 2).toBeCloseTo(WALL_HEIGHT);
  });

  it('starts at the floor on a black box, which has no raised deck', () => {
    const surface = projectionSurface('blackBox', stageDims(emptyScene('blackBox')))!;
    expect(surface.height).toBe(WALL_HEIGHT);
  });

  it('shows a whole picture as big as fits, keeping its shape', () => {
    const wall = { width: 15, height: 5 };
    // A 16:9 photo on a wall three times wider than tall fills the height, not the width.
    const photo = wholeFit(16 / 9, wall);
    expect(photo.height).toBe(5);
    expect(photo.width / photo.height).toBeCloseTo(16 / 9);
    // A very wide panorama fills the width instead.
    expect(wholeFit(5, wall).width).toBe(15);
  });

  it('has no back wall to project on in an arena', () => {
    expect(projectionSurface('arena', stageDims(emptyScene('arena')))).toBeNull();
  });

  it('trims the sides of a wide video evenly to fill a narrower wall', () => {
    const crop = coverCrop(16 / 9, 4 / 3);
    expect(crop.repeatY).toBe(1);
    expect(crop.repeatX).toBeCloseTo(0.75);
    expect(crop.offsetX).toBeCloseTo(0.125);
  });

  it('trims the top and bottom of a tall poster evenly to fill a wide wall', () => {
    const crop = coverCrop(2 / 3, 2);
    expect(crop.repeatX).toBe(1);
    expect(crop.repeatY).toBeCloseTo(1 / 3);
    expect(crop.offsetY).toBeCloseTo(1 / 3);
  });
});

describe('screen settings', () => {
  it('only offers a screen on stages with a back wall', () => {
    expect(stageHasScreen('endOn')).toBe(true);
    expect(stageHasScreen('blackBox')).toBe(true);
    expect(stageHasScreen('arena')).toBe(false);
  });

  it('remembers the screen after a refresh and when switching stage type', () => {
    const storage = memoryStorage();
    const scene = { ...emptyScene('endOn'), screen: { visible: true, mediaKind: 'video' as const, mediaName: 'storm.mp4' } };
    saveScene(scene, storage);
    expect(loadScene(storage).screen).toEqual(scene.screen);
    expect(changeStageType(scene, 'blackBox').screen).toEqual(scene.screen);
  });
});
