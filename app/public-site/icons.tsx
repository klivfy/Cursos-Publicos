import { markBook, markRibbon, paths } from "../../public/js/ui";

export function SiteIcon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name as keyof typeof paths] ?? paths.book} />
    </svg>
  );
}

export function SiteBrand() {
  return (
    <a className="brand" href="/">
      <svg aria-hidden="true" viewBox="0 0 40 40" width={36} height={36} fill="none">
        <rect width={40} height={40} rx={9} fill="#126953" />
        <path d={markBook} fill="#fff" />
        <path d={markRibbon} stroke="#d3df8e" strokeWidth={2.5} />
      </svg>
      <span>Curso Público</span>
    </a>
  );
}
