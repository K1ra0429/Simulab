import katex from "katex";
import "katex/dist/katex.min.css";

type KatexProps = {
  latex: string;
  display?: boolean;
  className?: string;
};

export default function Katex({ latex, display = false, className }: KatexProps) {
  const html = katex.renderToString(latex, {
    displayMode: display,
    throwOnError: false,
    strict: "ignore",
    trust: true,
  });
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
