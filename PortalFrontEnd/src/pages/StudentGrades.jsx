import React, { useEffect, useState } from 'react'
import { getGrades } from '../api/grades'

export default function StudentGrades() {
  const [grades, setGrades] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    getGrades()
      .then(data => setGrades(data.grades || []))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div>Loading grades...</div>
  if (error) return <div>Error: {error}</div>

  return (
    <div>
      <h1>My Grades</h1>
      {grades.length === 0 ? (
        <div>No grades found.</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Score</th>
              <th>Term</th>
            </tr>
          </thead>
          <tbody>
            {grades.map((grade, idx) => (
              <tr key={idx}>
                <td>{grade.subject || '-'}</td>
                <td>{grade.score || '-'}</td>
                <td>{grade.term || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
