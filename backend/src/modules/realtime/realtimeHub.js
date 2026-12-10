const clientsByUser = new Map();

function writeEvent(res, event, data) {
  try {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  } catch {
    // ignore broken pipe on closed SSE socket
  }
}

export const realtimeHub = {
  addClient(userId, res) {
    if (!clientsByUser.has(userId)) {
      clientsByUser.set(userId, new Set());
    }
    clientsByUser.get(userId).add(res);
  },

  removeClient(userId, res) {
    const set = clientsByUser.get(userId);
    if (!set) return;
    set.delete(res);
    if (set.size === 0) {
      clientsByUser.delete(userId);
    }
  },

  emitToUser(userId, event, data) {
    const set = clientsByUser.get(userId);
    if (!set) return;
    for (const res of set) {
      writeEvent(res, event, data);
    }
  },

  emitBroadcast(event, data) {
    for (const set of clientsByUser.values()) {
      for (const res of set) {
        writeEvent(res, event, data);
      }
    }
  },

  getConnectionCount() {
    let total = 0;
    for (const set of clientsByUser.values()) {
      total += set.size;
    }
    return total;
  },
};
