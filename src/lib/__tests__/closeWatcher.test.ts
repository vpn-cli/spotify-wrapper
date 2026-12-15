import { describe, it, expect, vi, afterEach } from 'vitest';
import { createCloseWatcherRegistry } from '../closeWatcher';

describe('createCloseWatcherRegistry', () => {
  const originalCloseWatcher = (window as unknown as { CloseWatcher?: unknown }).CloseWatcher;

  afterEach(() => {
    if (originalCloseWatcher === undefined) {
      delete (window as unknown as { CloseWatcher?: unknown }).CloseWatcher;
    } else {
      (window as unknown as { CloseWatcher?: unknown }).CloseWatcher = originalCloseWatcher;
    }
  });

  it('no-ops safely when window.CloseWatcher is unavailable', () => {
    delete (window as unknown as { CloseWatcher?: unknown }).CloseWatcher;
    const registry = createCloseWatcherRegistry();
    const onClose = vi.fn();

    expect(() => {
      registry.register('layer-1', onClose);
      registry.update('layer-1', { dismissible: false });
      registry.unregister('layer-1');
      registry.clear();
    }).not.toThrow();
  });

  it('creates one CloseWatcher per layer, invokes onClose, and prevents cancel when non-dismissible', () => {
    const instances: MockCloseWatcher[] = [];
    class MockCloseWatcher extends EventTarget {
      oncancel = null;
      onclose = null;
      destroyed = false;
      constructor() {
        super();
        instances.push(this);
      }
      destroy() {
        this.destroyed = true;
      }
      close() {
        this.dispatchEvent(new Event('close'));
      }
    }

    (window as unknown as { CloseWatcher?: unknown }).CloseWatcher = MockCloseWatcher;
    const registry = createCloseWatcherRegistry();
    const onClose = vi.fn();

    registry.register('now-playing', onClose);
    // Re-registering same layer id updates handler without creating a second watcher
    registry.register('now-playing', onClose);
    expect(instances).toHaveLength(1);

    // Non-dismissible prevents cancel and ignores close
    registry.update('now-playing', { dismissible: false });
    const cancelEv = new Event('cancel', { cancelable: true });
    instances[0].dispatchEvent(cancelEv);
    expect(cancelEv.defaultPrevented).toBe(true);

    instances[0].close();
    expect(onClose).not.toHaveBeenCalled();

    // Dismissible invokes onClose on close
    registry.update('now-playing', { dismissible: true });
    instances[1].close();
    expect(onClose).toHaveBeenCalledTimes(1);

    // Unregister destroys active watcher
    const onClose2 = vi.fn();
    registry.register('lyrics', onClose2);
    const active = instances[instances.length - 1];
    registry.unregister('lyrics');
    expect(active.destroyed).toBe(true);
  });
});
