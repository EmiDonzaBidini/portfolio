// Entrada para el pre-render en build (scripts/prerender.mjs).
// Genera el HTML estático de cada idioma para buscadores y crawlers de IA.
import { renderToString } from "react-dom/server";
import App, { type Lang } from "./app/App";

export {
  content,
  skillGroups,
  tools,
  heroTags,
  expertise,
  EMAIL,
  LINKEDIN,
} from "./app/App";

export function render(lang: Lang) {
  return renderToString(<App initialLang={lang} />);
}
