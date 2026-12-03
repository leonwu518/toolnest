/**
 * 五子棋 AI Worker：把搜索放到后台线程，主线程只负责动画与交互。
 * 单文件、无依赖，Vite 会把它打包成独立 chunk。
 */

import { chooseMove } from './ai.js';

self.onmessage = (event) => {
  const { id, board, player, level } = event.data || {};
  try {
    const result = chooseMove(board, player, { level });
    self.postMessage({ id, ok: true, ...result });
  } catch (error) {
    self.postMessage({ id, ok: false, error: String((error && error.message) || error) });
  }
};
