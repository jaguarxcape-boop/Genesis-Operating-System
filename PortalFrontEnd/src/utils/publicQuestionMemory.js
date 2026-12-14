/**
 * Persistent workspace memory for the public Question Generator.
 * Tracks returning teacher's frequent classes, active curriculum context, and preferences.
 */

const STORAGE_KEY = 'genesis_question_workspace_memory';
const MAX_RECENT_CLASSES = 3;

function readMemory() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { recentClasses: [], lastBatch: null };
    const parsed = JSON.parse(raw);
    return {
      recentClasses: Array.isArray(parsed.recentClasses) ? parsed.recentClasses : [],
      lastBatch: parsed.lastBatch || null,
    };
  } catch (err) {
    console.warn('Could not read question workspace memory:', err);
    return { recentClasses: [], lastBatch: null };
  }
}

function writeMemory(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Could not write question workspace memory:', err);
  }
}

/**
 * Record a class context when questions are configured or generated.
 */
export function recordClassContext({ subject, department, level, quantity, bloom, difficulty }) {
  if (!subject || !level) return;

  const memory = readMemory();
  const existingIndex = memory.recentClasses.findIndex(
    (item) => item.subject.toLowerCase() === subject.toLowerCase() && item.level.toLowerCase() === level.toLowerCase()
  );

  const entry = {
    subject,
    department: department || '',
    level,
    quantity: quantity || 5,
    bloom: bloom || 4,
    difficulty: difficulty || 'core',
    lastUsed: new Date().toISOString(),
  };

  if (existingIndex >= 0) {
    // Move to front with updated preferences
    memory.recentClasses.splice(existingIndex, 1);
  }
  memory.recentClasses.unshift(entry);

  if (memory.recentClasses.length > MAX_RECENT_CLASSES) {
    memory.recentClasses = memory.recentClasses.slice(0, MAX_RECENT_CLASSES);
  }

  writeMemory(memory);
}

/**
 * Get the list of up to 3 recently taught classes.
 */
export function getRecentClasses() {
  return readMemory().recentClasses;
}

/**
 * Record the full context of a generated batch (for Bit 2 Jump Back In).
 */
export function recordLastBatch(batchData) {
  if (!batchData) return;
  const memory = readMemory();
  memory.lastBatch = {
    generationId: batchData.generation_id || null,
    subject: batchData.subject || batchData.indicator?.subject || '',
    level: batchData.level || batchData.indicator?.level || '',
    department: batchData.department || '',
    indicator: batchData.indicator ? {
      id: batchData.indicator.id,
      code: batchData.indicator.code,
      description: batchData.indicator.description,
      subject: batchData.indicator.subject,
      level: batchData.indicator.level,
    } : null,
    quantity: batchData.quantity || 5,
    bloom: batchData.bloom || 4,
    difficulty: batchData.difficulty || 'core',
    timestamp: new Date().toISOString(),
  };

  // Also update recent classes list
  if (memory.lastBatch.subject && memory.lastBatch.level) {
    recordClassContext({
      subject: memory.lastBatch.subject,
      department: memory.lastBatch.department,
      level: memory.lastBatch.level,
      quantity: memory.lastBatch.quantity,
      bloom: memory.lastBatch.bloom,
      difficulty: memory.lastBatch.difficulty,
    });
  } else {
    writeMemory(memory);
  }
}

/**
 * Get the last generated batch context.
 */
export function getLastBatch() {
  const memory = readMemory();
  if (memory.lastBatch) return memory.lastBatch;

  // Fallback to existing saved batch in localStorage if present
  try {
    const raw = window.localStorage.getItem('genesis_public_question_batch');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.indicator) {
        return {
          generationId: parsed.generation_id || null,
          subject: parsed.indicator.subject || '',
          level: parsed.indicator.level || '',
          department: '',
          indicator: parsed.indicator,
          quantity: parsed.quantity || 5,
          bloom: parsed.bloom || 4,
          difficulty: parsed.difficulty || 'core',
          timestamp: new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.debug('Could not read fallback batch:', err);
  }
  return null;
}

/**
 * Format ISO timestamp into human-readable relative time (e.g., '10m ago', 'Yesterday').
 */
/**
 * Format ISO timestamp into human-readable relative time (e.g., '10m ago', 'Yesterday').
 */
export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  try {
    const then = new Date(isoString);
    const now = new Date();
    const diffSec = Math.floor((now - then) / 1000);
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

/**
 * Fetch recent generations from backend server and sync into local workspace memory.
 * Useful if teacher cleared localStorage or accesses from another tab.
 */
export async function syncRecentGenerationsFromServer(visitorId, apiBaseUrl = '/api') {
  if (!visitorId) return [];
  try {
    const res = await fetch(`${apiBaseUrl}/ai-coach/question-generator/public/recent/?visitor_id=${encodeURIComponent(visitorId)}`);
    if (!res.ok) return [];
    const data = await res.json();
    const results = data.results || [];
    if (!results.length) return [];

    const memory = readMemory();
    // If local memory has no recent classes, populate from server
    if (memory.recentClasses.length === 0) {
      const serverClasses = [];
      for (const item of results) {
        if (item.subject && item.level) {
          const exists = serverClasses.some(
            (c) => c.subject.toLowerCase() === item.subject.toLowerCase() && c.level.toLowerCase() === item.level.toLowerCase()
          );
          if (!exists) {
            serverClasses.push({
              subject: item.subject,
              department: '',
              level: item.level,
              quantity: item.quantity_requested || 5,
              bloom: item.bloom_level || 4,
              difficulty: item.difficulty_level || 'core',
              lastUsed: item.created_at,
            });
          }
        }
      }
      if (serverClasses.length > 0) {
        memory.recentClasses = serverClasses.slice(0, MAX_RECENT_CLASSES);
        writeMemory(memory);
      }
    }
    return results;
  } catch (err) {
    console.debug('Could not sync recent question generations from server:', err);
    return [];
  }
}



