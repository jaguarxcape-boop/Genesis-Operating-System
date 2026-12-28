import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, Share2 } from 'lucide-react';
import { getLearnShare, reportLearnShare } from './learnAuthApi';
import { Skeleton } from '../../components/ui/Skeleton';
import { useSound } from '../../hooks/useSound';

export default function LearnSharedResource() {
  const { token } = useParams();
  const { playClick, playSuccess, playError } = useSound();
  const [resource, setResource] = useState(null);
  const [error, setError] = useState('');
  const [reported, setReported] = useState(false);

  useEffect(() => {
    let active = true;
    getLearnShare(token)
      .then((data) => active && setResource(data))
      .catch((loadError) => active && setError(loadError.message));
    return () => {
      active = false;
    };
  }, [token]);

  const report = async (reason) => {
    playClick();
    try {
      await reportLearnShare(token, reason);
      playSuccess();
      setReported(true);
    } catch (reportError) {
      playError();
      setError(reportError.message);
    }
  };

  if (error) {
    return (
      <section className="learn-page learn-shared-resource" role="alert">
        <div className="learn-shared-content">
          <span className="learn-eyebrow"><AlertTriangle size={15} aria-hidden="true" /> UNAVAILABLE</span>
          <h1>Resource unavailable</h1>
          <p>{error}</p>
        </div>
      </section>
    );
  }

  if (!resource) {
    return (
      <section className="learn-page learn-shared-resource" aria-busy="true" aria-label="Loading shared resource">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-9 w-3/4" />
        <div className="learn-shared-content" style={{ display: 'grid', gap: '12px' }}>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-24 w-full" />
        </div>
      </section>
    );
  }

  const content = resource.resource?.content || resource.resource?.summary || '';
  return (
    <section className="learn-page learn-shared-resource" aria-labelledby="shared-resource-title">
      <span className="learn-eyebrow"><Share2 size={16} aria-hidden="true" /> SHARED RESOURCE</span>
      <h1 id="shared-resource-title">{resource.title}</h1>
      {typeof content === 'string' ? (
        <div className="learn-shared-content">{content}</div>
      ) : (
        <pre className="learn-shared-content">{JSON.stringify(content, null, 2)}</pre>
      )}
      {reported ? (
        <p className="learn-shared-report-confirm" role="status">Thank you. This resource has been reported for review.</p>
      ) : (
        <div className="learn-shared-report">
          <span><AlertTriangle size={16} aria-hidden="true" /> Report this resource</span>
          <button type="button" onClick={() => report('copyright')}>Copyright</button>
          <button type="button" onClick={() => report('privacy')}>Privacy</button>
          <button type="button" onClick={() => report('unsafe')}>Unsafe</button>
          <button type="button" onClick={() => report('spam')}>Spam</button>
        </div>
      )}
    </section>
  );
}
