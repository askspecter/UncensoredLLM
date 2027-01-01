// Bracket logo, drawn inline in the logo's gray.
const SHAPES = (
  <>
    <path d="M0.8 0H17.2a.8.8 0 0 1 .8.8v5a.8.8 0 0 1-.8.8H8V39h9.2a.8.8 0 0 1 .8.8v5a.8.8 0 0 1-.8.8H.8a.8.8 0 0 1-.8-.8V.8A.8.8 0 0 1 .8 0Z" />
    <path d="M70.2 0H53.8a.8.8 0 0 0-.8.8v5a.8.8 0 0 0 .8.8H63V39h-9.2a.8.8 0 0 0-.8.8v5a.8.8 0 0 0 .8.8h16.4a.8.8 0 0 0 .8-.8V.8a.8.8 0 0 0-.8-.8Z" />
    <rect x="15.5" y="15.6" width="17.6" height="17" rx="1.6" />
    <rect x="38" y="15.6" width="17.6" height="17" rx="1.6" />
  </>
);

export default function BrandMark({ className = "", color = "#a7a7a7" }: { className?: string; color?: string }) {
  return <svg viewBox="0 0 71 46" className={className} aria-hidden><g fill={color}>{SHAPES}</g></svg>;
}
