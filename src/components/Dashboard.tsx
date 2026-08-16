import { FileText, FolderOpen, Sparkles } from 'lucide-react'

interface DashboardProps {
  error: string | null
  onOpen(): void
}

export function Dashboard({ error, onOpen }: DashboardProps) {
  return (
    <main className="dashboard">
      <nav className="dashboard-nav">
        <div className="wordmark"><span className="brand-mark">N</span> Novelty</div>
        <span className="milestone-pill">Milestone 0</span>
      </nav>

      <section className="dashboard-hero">
        <div className="hero-copy">
          <p className="eyebrow"><Sparkles size={14} /> A quieter way to read</p>
          <h1>Your documents,<br /><em>ready for thought.</em></h1>
          <p className="hero-description">
            Open a PDF in a focused reading space with selectable text and a conversation panel ready for what comes next.
          </p>
        </div>

        <div className="open-card">
          <div className="file-illustration" aria-hidden="true">
            <FileText size={48} strokeWidth={1.4} />
            <span>PDF</span>
          </div>
          <h2>Begin with a document</h2>
          <p>Choose a PDF from your Mac to start reading.</p>
          <button className="button button--primary button--wide" onClick={onOpen}>
            <FolderOpen size={18} /> Open PDF
          </button>
          <p className="drop-hint">Native file selection keeps your document on this device.</p>
          {error && <p className="inline-error" role="alert">{error}</p>}
        </div>
      </section>

      <footer className="dashboard-footer">Designed for deep reading · Built on PDF.js</footer>
    </main>
  )
}
