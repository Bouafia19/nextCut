/**
 * @fileoverview Command/transaction-based Undo/Redo history manager.
 * Avoids storing full document snapshots for pointer movements.
 */

/**
 * Creates an undo/redo history manager.
 * @param {{ maxEntries?: number }} [opts]
 */
export function createHistoryManager(opts = {}) {
  const maxEntries = opts.maxEntries ?? 100;
  /** @type {Array<{ label: string, undo: () => void, redo: () => void }>} */
  let undoStack = [];
  /** @type {Array<{ label: string, undo: () => void, redo: () => void }>} */
  let redoStack = [];

  return {
    /**
     * Executes a command and pushes it onto the undo stack.
     * @param {{ label: string, undo: () => void, redo: () => void }} cmd
     */
    execute(cmd) {
      cmd.redo();
      undoStack.push(cmd);
      if (undoStack.length > maxEntries) {
        undoStack.shift();
      }
      redoStack = [];
    },

    /**
     * Pushes an already-applied command onto the undo stack (e.g. after a completed drag).
     * @param {{ label: string, undo: () => void, redo: () => void }} cmd
     */
    pushApplied(cmd) {
      undoStack.push(cmd);
      if (undoStack.length > maxEntries) {
        undoStack.shift();
      }
      redoStack = [];
    },

    undo() {
      const cmd = undoStack.pop();
      if (!cmd) return false;
      cmd.undo();
      redoStack.push(cmd);
      return true;
    },

    redo() {
      const cmd = redoStack.pop();
      if (!cmd) return false;
      cmd.redo();
      undoStack.push(cmd);
      return true;
    },

    clear() {
      undoStack = [];
      redoStack = [];
    },

    get canUndo() {
      return undoStack.length > 0;
    },

    get canRedo() {
      return redoStack.length > 0;
    },

    get undoCount() {
      return undoStack.length;
    },

    get redoCount() {
      return redoStack.length;
    },
  };
}
