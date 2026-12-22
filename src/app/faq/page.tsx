import { questions } from "@/text/questions";
import { pageMetadata } from "../site";
import "../text.css";

export const metadata = pageMetadata("/faq/", "FAQ", "Is my chat uploaded? Can people stay anonymous? Which apps does it work with? Short answers about ChatRewind.");
const data = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: questions.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
};
export default function Page() {
  return (
    <article className="text-page">
      <script type="application/ld+json">{JSON.stringify(data)}</script>
      <header className="text-head">
        <h1>Questions and answers</h1>
        <p>If yours is missing, the source code is public and open for questions.</p>
      </header>
      <dl className="answers">
        {questions.map(([question, answer]) => (
          <div key={question}>
            <dt>{question}</dt>
            <dd>{answer}</dd>
          </div>
        ))}
      </dl>
      <p className="text-next">
        <a className="key main large" href="/editor/">
          Rewind a chat
        </a>
        <a className="key large" href="/guide/">
          How it works
        </a>
      </p>
    </article>
  );
}
