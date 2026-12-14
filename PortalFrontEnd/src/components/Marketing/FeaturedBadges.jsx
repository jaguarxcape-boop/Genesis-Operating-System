import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../api/config';
import './FeaturedBadges.css';

export default function FeaturedBadges({ site }) {
  const [badges, setBadges] = useState([]);
  const [status, setStatus] = useState('loading');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const endpoint = `${API_BASE_URL}/marketing/featured-badges/?site=${encodeURIComponent(site)}&placement=homepage`;

    const loadBadges = async () => {
      try {
        const response = await fetch(endpoint, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Featured badges request failed (${response.status}).`);
        }

        const result = await response.json();
        if (!Array.isArray(result)) {
          throw new Error('Featured badges response was not a list.');
        }

        setBadges(result);
        setStatus('success');
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Unable to load public featured badges.', error);
        setStatus('error');
      }
    };

    loadBadges();
    return () => controller.abort();
  }, [retryCount, site]);

  if (status === 'loading' || (status === 'success' && badges.length === 0)) {
    return null;
  }

  if (status === 'error') {
    return (
      <section className="featured-badges" aria-labelledby="featured-badges-title">
        <div className="featured-badges-heading">
          <span className="featured-badges-eyebrow">RECOGNITION</span>
          <h2 id="featured-badges-title">Featured on</h2>
        </div>
        <p className="featured-badges-error" role="status">
          Featured listings could not be loaded.
          <button type="button" onClick={() => {
            setStatus('loading');
            setRetryCount((count) => count + 1);
          }}>
            Try again
          </button>
        </p>
      </section>
    );
  }

  return (
    <section className="featured-badges" aria-labelledby="featured-badges-title">
      <div className="featured-badges-heading">
        <span className="featured-badges-eyebrow">RECOGNITION</span>
        <h2 id="featured-badges-title">Featured on</h2>
      </div>
      <div className="featured-badges-list">
        {badges.map((badge) => (
          <a
            className="featured-badge"
            href={badge.destination_url}
            key={badge.id}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${badge.provider_name} (opens in a new tab)`}
          >
            <img
              src={badge.image_url}
              alt={badge.alt_text}
              width="200"
              height="60"
              loading="lazy"
              decoding="async"
            />
          </a>
        ))}
      </div>
    </section>
  );
}
