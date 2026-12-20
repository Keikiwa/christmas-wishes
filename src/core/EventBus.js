/**
 * 轻量发布/订阅事件总线
 * 用于完全解耦 3D 引擎、媒体管理、状态机与 DOM 视图层。
 */
export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this._listeners = new Map();
  }

  on(eventName, handler) {
    if (!this._listeners.has(eventName)) {
      this._listeners.set(eventName, new Set());
    }
    this._listeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  }

  once(eventName, handler) {
    const off = this.on(eventName, (payload) => {
      off();
      handler(payload);
    });
    return off;
  }

  off(eventName, handler) {
    const bucket = this._listeners.get(eventName);
    if (!bucket) return;
    bucket.delete(handler);
    if (bucket.size === 0) {
      this._listeners.delete(eventName);
    }
  }

  emit(eventName, payload) {
    const bucket = this._listeners.get(eventName);
    if (!bucket) return;
    for (const handler of Array.from(bucket)) {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[EventBus] 事件 "${eventName}" 处理器执行异常:`, err);
      }
    }
  }

  clear() {
    this._listeners.clear();
  }
}
