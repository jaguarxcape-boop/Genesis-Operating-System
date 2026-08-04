import React, { useState } from 'react'
import { CheckSquare, Square, Calendar, Eye } from 'lucide-react'

export default function TaskCenterWidget({ data = [], readOnly = false }) {
  const [taskList, setTaskList] = useState(data)

  const toggleTask = (id) => {
    // Guard: do nothing if this workspace is read-only
    if (readOnly) return
    setTaskList((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    )
  }

  return (
    <div className="dash-widget-card task-center-card">
      <div className="widget-header">
        <div className="title-group">
          <CheckSquare size={18} className="icon-blue" />
          <h3>My Operational Tasks</h3>
        </div>
        {readOnly && (
          <span className="readonly-badge">
            <Eye size={12} /> View Only
          </span>
        )}
      </div>

      <div className="task-list">
        {taskList.map((task) => (
          <div
            key={task.id}
            className={`task-row ${task.completed ? 'completed' : ''} ${readOnly ? 'task-row--readonly' : ''}`}
            onClick={() => toggleTask(task.id)}
            style={{ cursor: readOnly ? 'default' : 'pointer' }}
          >
            <button
              className="task-checkbox"
              disabled={readOnly}
              aria-label={readOnly ? 'Read-only task' : 'Toggle task completion'}
            >
              {task.completed
                ? <CheckSquare size={16} className="text-emerald" />
                : <Square size={16} style={{ opacity: readOnly ? 0.4 : 1 }} />
              }
            </button>
            <div className="task-info">
              <span className="task-title">{task.title}</span>
              <span className="task-due"><Calendar size={12} /> Due: {task.due}</span>
            </div>
            <span className={`priority-tag p-${task.priority?.toLowerCase()}`}>
              {task.priority}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
