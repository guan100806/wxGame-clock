/**
 * 统一启动入口：自动识别微信小游戏环境或浏览器本地预览环境
 */

import { PlatformAdapter } from './platform.js';
import { StorageManager } from './storage.js';
import { AudioManager } from './audio.js';
import { AdManager } from './ads.js';
import { TimeTapGame } from './game.js';

export function bootGame(existingCanvas = null) {
  const platform = new PlatformAdapter();
  platform.init(existingCanvas);

  const storage = new StorageManager(platform);
  const audio = new AudioManager(platform, storage);
  const ads = new AdManager(platform);
  const game = new TimeTapGame(platform, storage, audio, ads);

  game.start();
  return { platform, storage, audio, ads, game };
}
