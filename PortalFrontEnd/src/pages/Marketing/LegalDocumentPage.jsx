import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, BookOpen, Lock, School, Sparkles, Download, FileText } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Helmet } from 'react-helmet-async';
import GenesisLoader from '../../components/Common/GenesisLoader';
import { isStagingNoIndexHostname } from '../../api/config';
import { PATHS } from '../../routes/paths';
import './LegalDocumentPage.css';

const documentCatalog = {
  '/legal/privacy-policy': {
    title: 'Privacy Policy',
    eyebrow: 'Privacy notice',
    summary: 'How GenesisOs, a subsidiary of Red Orbit Solutions Limited, handles school, staff, student, parent, guardian, finance, upload, and technical data.',
    updated: 'August 7, 2026',
    icon: ShieldCheck,
  },
  '/legal/terms-of-service': {
    title: 'Terms of Service',
    eyebrow: 'Platform terms',
    summary: 'The user-facing platform terms for school-authorised access, student accounts, acceptable use, payments, third-party services, and liability alignment.',
    updated: 'August 7, 2026',
    icon: BookOpen,
  },
  '/legal/school-service-agreement': {
    title: 'School Service Agreement',
    eyebrow: 'School contract',
    summary: 'The school-facing agreement between GenesisOs, a subsidiary of Red Orbit Solutions Limited, and subscribing schools, including free launch terms, per-student per-term pricing, Paystack integration, and service responsibilities.',
    updated: 'August 7, 2026',
    icon: School,
  },
  '/legal/data-processing-agreement': {
    title: 'Data Processing Agreement',
    eyebrow: 'Data processing',
    summary: 'The data-processing terms for school-controlled records, student data, named launch subprocessors, security assistance, incident handling, and export/deletion obligations.',
    updated: 'August 7, 2026',
    icon: Lock,
  },
  '/legal/order-form-template': {
    title: 'Order Form Template',
    eyebrow: 'Signing workflow',
    summary: 'The school-specific template used to capture launch type, modules, free-launch dates, per-student per-term pricing, Paystack payment-link terms, contacts, and document precedence.',
    updated: 'August 7, 2026',
    icon: FileText,
  },
};

const normalizeLegalPath = (value = '') => {
  const withoutTrailingSlash = value.replace(/\/$/, '');
  return withoutTrailingSlash || '/legal/privacy-policy';
};

export default function LegalDocumentPage({ overridePath, embedded = false } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const pathname = normalizeLegalPath(overridePath || location.pathname);
  const [markdown, setMarkdown] = useState('');
  const [loading, setLoading] = useState(true);
  const printContentRef = React.useRef(null);

  const docMeta = documentCatalog[pathname] || documentCatalog['/legal/privacy-policy'];
  const Icon = docMeta.icon;

  useEffect(() => {
    const slug = pathname.replace(/^\/legal\//, '') || 'privacy-policy';
    const legalBasePath = `${import.meta.env.BASE_URL || '/'}legal/`.replace(/\/+/g, '/');
    const path = `${legalBasePath}${slug}.md`;

    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(path);
        if (!res.ok) throw new Error('Not found');
        const text = await res.text();
        setMarkdown(text);
        const title = docMeta.title || (text.match(/^#\s+(.+)$/m) || [])[1] || 'Legal Document';
        document.title = `${title} | GenesisOs`;
      } catch (err) {
        setMarkdown(`# ${docMeta.title}\n\nUnable to load this legal document at this time.`);
        document.title = `${docMeta.title} | GenesisOs`;
      } finally {
        setLoading(false);
        if (!embedded) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    };

    load();
  }, [pathname, docMeta, embedded]);

  const handleDownloadPdf = () => {
    const printWindow = window.open('', '_blank');
    const printableMarkup = printContentRef.current?.innerHTML || '';

    if (!printWindow || !printableMarkup) return;

    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
<html>
  <head>
    <title>${docMeta.title} - GenesisOs</title>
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
      table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12px; }
      th, td { border: 1px solid #d1d5db; padding: 6px; vertical-align: top; }
      th { background: #f3f4f6; color: #111827; }
      .print-meta { margin: 0 0 20px; padding-bottom: 12px; border-bottom: 1px solid #d1d5db; color: #6b7280; font-size: 12px; }
    </style>
  </head>
  <body>
    <main>
      <div class="print-meta">Last updated ${docMeta.updated} | GenesisOs | Operated by Red Orbit Solutions Limited</div>
      ${printableMarkup}
    </main>
  </body>
</html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 250);
  };

  const markdownComponents = {
    h1: ({ node, ...props }) => <h1 {...props} className="legal-markdown-title" />,
    h2: ({ node, ...props }) => {
      const text = props.children?.[0] ?? '';
      const slug = String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      return <h2 id={slug} {...props} className="legal-markdown-heading" />;
    },
    h3: ({ node, ...props }) => <h3 {...props} className="legal-markdown-subheading" />,
    p: ({ node, ...props }) => <p {...props} className="legal-markdown-paragraph" />,
    ul: ({ node, ...props }) => <ul {...props} className="legal-markdown-list" />,
    ol: ({ node, ...props }) => <ol {...props} className="legal-markdown-list" />,
    li: ({ node, ...props }) => <li {...props} className="legal-markdown-list-item" />,
    a: ({ node, ...props }) => <a {...props} className="legal-markdown-link" />,
    strong: ({ node, ...props }) => <strong {...props} className="legal-markdown-strong" />,
    table: ({ node, ...props }) => <div className="legal-table-wrap"><table {...props} /></div>,
    th: ({ node, ...props }) => <th {...props} className="legal-markdown-th" />,
    td: ({ node, ...props }) => <td {...props} className="legal-markdown-td" />,
  };

  return (
    <div className={`legal-doc-page ${embedded ? 'legal-doc-page-embedded' : ''}`}>
      <Helmet>
        <title>{docMeta.title} | GenesisOs</title>
        <meta name="description" content={docMeta.summary} />
        {isStagingNoIndexHostname() && <meta name="robots" content="noindex,nofollow" />}
        <link rel="canonical" href={`https://genesisengine.org${pathname}`} />
      </Helmet>
      <div className="legal-doc-shell">
        {!embedded && (
          <button className="legal-doc-back" onClick={() => navigate(PATHS.MARKETING.HOME)}>
            <ArrowLeft size={16} />
            Back to home
          </button>
        )}

        <div className="legal-doc-card">
          <div className="legal-doc-hero">
            <div className="legal-doc-hero-top">
              <div className="legal-doc-badge">
                <Icon size={16} />
                {docMeta.eyebrow}
              </div>
              <button className="legal-doc-download" onClick={handleDownloadPdf} disabled={loading}>
                <Download size={16} />
                Download PDF
              </button>
            </div>
            <h1>{docMeta.title}</h1>
            <p>{docMeta.summary}</p>
            <div className="legal-doc-status">Pre-lawyer review draft. Final customer documents still require Ghanaian lawyer review.</div>
            <div className="legal-doc-meta">
              <span>Last updated {docMeta.updated}</span>
              <span>Operated by Red Orbit Solutions Limited</span>
              <span className="legal-doc-meta-pill">
                <Sparkles size={14} />
                Published on GenesisOs
              </span>
            </div>
          </div>

          <div className="legal-doc-content">
            {loading ? (
              <div className="legal-markdown-loading" style={{ minHeight: '400px', position: 'relative' }}>
                <GenesisLoader loading={true} message="Loading document..." />
              </div>
            ) : (
              <article className="legal-markdown-article" ref={printContentRef}>
                <ReactMarkdown components={markdownComponents}>{markdown}</ReactMarkdown>
              </article>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
