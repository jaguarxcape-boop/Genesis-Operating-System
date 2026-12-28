import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe,
  Shield,
  ChevronRight,
  ArrowLeft,
  List,
  X,
  Download,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Helmet } from 'react-helmet-async';
import GenesisLoader from '../../components/Common/GenesisLoader';
import { isStagingNoIndexHostname } from '../../api/config';
import { PATHS } from '../../routes/paths';
import './PrivacyPolicy.css';

const sections = [
  { id: 'introduction', label: 'Introduction' },
  { id: 'info-collected', label: 'Information We Collect' },
  { id: 'how-we-use', label: 'How We Use Your Data' },
  { id: 'sharing', label: 'Sharing & Disclosure' },
  { id: 'cookies', label: 'Cookies & Tracking' },
  { id: 'retention', label: 'Retention & Security' },
  { id: 'transfers', label: 'International Transfers' },
  { id: 'rights', label: 'Your Privacy Rights' },
  { id: 'children', label: "Children's Privacy" },
  { id: 'changes', label: 'Policy Changes' },
  { id: 'contact', label: 'Contact Us' },
];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, delay: i * 0.05, ease: [0.4, 0, 0.2, 1] },
  }),
};

export default function PrivacyPolicy({ canonicalUrl = 'https://genesisengine.org/privacy', embedded = false } = {}) {
  const navigate = useNavigate();
  const [isTocOpen, setIsTocOpen] = useState(false);
  const [markdown, setMarkdown] = useState('');
  const [loading, setLoading] = useState(true);
  const printContentRef = React.useRef(null);

  useEffect(() => {
    const loadMarkdown = async () => {
      try {
        const legalPath = `${import.meta.env.BASE_URL || '/'}legal/privacy-policy.md`.replace(/\/+/g, '/');
        const response = await fetch(legalPath);
        if (!response.ok) throw new Error('Failed to load privacy policy');
        const text = await response.text();
        setMarkdown(text);
      } catch (error) {
        setMarkdown('# Privacy Policy\n\nUnable to load the privacy policy at this time.');
      } finally {
        setLoading(false);
      }
    };

    loadMarkdown();
    if (embedded) return undefined;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const prevTitle = document.title;
    document.title = 'Privacy Policy | GenesisOs';
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') ?? '';
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        'Read the GenesisOs Privacy Policy. Learn how we collect, use, and protect data for Ghanaian educational institutions.'
      );
    }
    const canonical = document.querySelector('link[rel="canonical"]');
    const prevCanonical = canonical?.getAttribute('href') ?? '';
    if (canonical) canonical.setAttribute('href', canonicalUrl);

    return () => {
      document.title = prevTitle;
      if (metaDesc) metaDesc.setAttribute('content', prevDesc);
      if (canonical) canonical.setAttribute('href', prevCanonical);
    };
  }, [canonicalUrl, embedded]);

  const scrollTo = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDownloadPdf = () => {
    const printWindow = window.open('', '_blank');
    const printableMarkup = printContentRef.current?.innerHTML || '';

    if (!printWindow || !printableMarkup) return;

    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
<html>
  <head>
    <title>Privacy Policy - GenesisOs</title>
    <style>
      @page { margin: 0.65in; }
      * { box-sizing: border-box; }
      body { margin: 0; color: #111827; background: #ffffff; font-family: Arial, Helvetica, sans-serif; line-height: 1.6; }
      main { max-width: 760px; margin: 0 auto; }
      h1 { font-size: 28px; line-height: 1.2; margin: 0 0 18px; color: #111827; }
      h2 { font-size: 18px; margin: 24px 0 8px; color: #111827; page-break-after: avoid; }
      h3 { font-size: 15px; margin: 18px 0 6px; color: #111827; page-break-after: avoid; }
      p { margin: 0 0 10px; color: #374151; }
      ul, ol { margin: 0 0 12px 22px; padding: 0; color: #374151; }
      li { margin: 4px 0; }
      strong { color: #111827; }
      a { color: #075985; }
      .print-meta { margin: 0 0 20px; padding-bottom: 12px; border-bottom: 1px solid #d1d5db; color: #6b7280; font-size: 12px; }
    </style>
  </head>
  <body>
    <main>
      <div class="print-meta">Last updated August 7, 2026 | GenesisOs</div>
      ${printableMarkup}
    </main>
  </body>
</html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 250);
  };

  const markdownComponents = {
    h2: ({ node, ...props }) => {
      const text = props.children?.[0] ?? '';
      const slug = String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      return <h2 id={slug} {...props} className="pp-markdown-heading" />;
    },
    h3: ({ node, ...props }) => <h3 {...props} className="pp-markdown-subheading" />,
    p: ({ node, ...props }) => <p {...props} className="pp-markdown-paragraph" />,
    ul: ({ node, ...props }) => <ul {...props} className="pp-markdown-list" />,
    li: ({ node, ...props }) => <li {...props} className="pp-markdown-list-item" />,
    a: ({ node, ...props }) => <a {...props} className="pp-markdown-link" />,
  };

  const MainTag = embedded ? 'div' : 'main';

  return (
    <div className={`pp-root${embedded ? ' is-embedded' : ''}`}>
      {!embedded && (
        <Helmet>
          <title>Privacy Policy | GenesisOs</title>
          <meta name="description" content="Read the GenesisOs Privacy Policy. Learn how we collect, use, and protect data for Ghanaian educational institutions." />
          {isStagingNoIndexHostname() && <meta name="robots" content="noindex,nofollow" />}
          <link rel="canonical" href={canonicalUrl} />
        </Helmet>
      )}
      {!embedded && (
        <>
          <div className="pp-glow pp-glow-1" />
          <div className="pp-glow pp-glow-2" />
        </>
      )}

      {!embedded && (
        <nav className="pp-topbar">
          <button className="pp-back-btn" onClick={() => navigate(PATHS.MARKETING.HOME)} id="pp-back-btn">
            <ArrowLeft size={16} />
            <span className="pp-back-label">Back to Home</span>
          </button>
          <div className="pp-topbar-brand">
            <Globe className="pp-brand-icon" size={18} />
            <span>GenesisOs</span>
          </div>
          <div className="pp-topbar-actions">
            <button className="pp-download-btn" onClick={handleDownloadPdf} disabled={loading}>
              <Download size={18} />
              <span>Download PDF</span>
            </button>
            <button
              className="pp-toc-toggle"
              onClick={() => setIsTocOpen(true)}
              id="pp-toc-toggle-btn"
              aria-label="Open table of contents"
            >
              <List size={18} />
              <span>Sections</span>
            </button>
          </div>
        </nav>
      )}

      {isTocOpen && (
        <div className="pp-toc-overlay" onClick={() => setIsTocOpen(false)}>
          <div className="pp-toc-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="pp-toc-drawer-header">
              <span>Jump to Section</span>
              <button className="pp-toc-drawer-close" onClick={() => setIsTocOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <nav className="pp-toc-drawer-nav">
              {sections.map(({ id, label }) => (
                <button key={id} className="pp-toc-drawer-item" onClick={() => { scrollTo(id); setIsTocOpen(false); }}>
                  {label}
                  <ChevronRight size={13} className="pp-toc-arrow" />
                </button>
              ))}
            </nav>
            <div className="pp-sidebar-badge pp-toc-drawer-badge">
              <Shield size={13} />
              GenesisOs Privacy Notice
            </div>
          </div>
        </div>
      )}

      <div className="pp-layout">
        <aside className="pp-sidebar">
          <p className="pp-sidebar-label">On this page</p>
          <nav className="pp-toc">
            {sections.map(({ id, label }) => (
              <button key={id} className="pp-toc-item" onClick={() => scrollTo(id)}>
                {label}
                <ChevronRight size={12} className="pp-toc-arrow" />
              </button>
            ))}
          </nav>
          <div className="pp-sidebar-badge">
            <Shield size={14} />
            GenesisOs Privacy Notice
          </div>
        </aside>

        <MainTag className="pp-main">
          {loading ? (
            <div className="pp-markdown-loading" style={{ minHeight: '400px', position: 'relative' }}>
              <GenesisLoader loading={true} message="Loading Privacy Policy..." />
            </div>
          ) : (
            <article className="pp-markdown-content" ref={printContentRef}>
              <ReactMarkdown components={markdownComponents}>{markdown}</ReactMarkdown>
            </article>
          )}
        </MainTag>
      </div>
    </div>
  );
}
