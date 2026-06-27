import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Copy, Check } from "lucide-react";
import { useState } from "react";

function CodeBlock({ inline, className, children, ...props }) {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || "");
  const lang = match?.[1] || "text";
  const code = String(children).replace(/\n$/, "");

  if (inline) {
    return <code className={className} {...props}>{children}</code>;
  }

  const copy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="code-window my-3">
      <div className="code-window-header">
        <div className="code-dots">
          <span className="code-dot" style={{ background: "#FF5F56" }} />
          <span className="code-dot" style={{ background: "#FFBD2E" }} />
          <span className="code-dot" style={{ background: "#27C93F" }} />
        </div>
        <div className="text-xs text-[var(--text-muted)]">{lang}</div>
        <button onClick={copy} data-testid="code-copy-btn" className="text-xs text-[var(--text-muted)] hover:text-white flex items-center gap-1">
          {copied ? <><Check size={12}/> Copied</> : <><Copy size={12}/> Copy</>}
        </button>
      </div>
      <SyntaxHighlighter language={lang} style={oneDark} customStyle={{ margin: 0, background: "#111113", padding: "1rem", fontSize: "0.85rem" }}>
        {code}
      </SyntaxHighlighter>
    </div>
  );
}

export default function Markdown({ children }) {
  return (
    <div className="prose-arya">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ code: CodeBlock }}>
        {children || ""}
      </ReactMarkdown>
    </div>
  );
}
