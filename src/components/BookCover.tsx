// A project's cover: its picture, or a cloth binding with the title stamped on it.
import { ShelfProject, assetUrl } from '../lib/api'

export const CLOTHS: [string, string, string][] = [ // key, name, colour
  ['oxblood', 'Red', '#7a2e28'], ['forest', 'Green', '#2f4a39'], ['ink', 'Blue', '#26395a'], ['walnut', 'Brown', '#5a3e2b'],
  ['plum', 'Plum', '#54304d'], ['slate', 'Slate', '#41474f'], ['ochre', 'Ochre', '#8a6420'], ['teal', 'Teal', '#1f5257'],
  ['rust', 'Rust', '#96492a'], ['olive', 'Olive', '#55602f'], ['indigo', 'Indigo', '#3f3a6e'], ['charcoal', 'Charcoal', '#33312f'],
]

// Until one is chosen, each project keeps a colour of its own, drawn from the first
// eight so that adding colours never repaints a shelf.
export function cloth(project: { id: string; coverStyle: string | null }) {
  const chosen = CLOTHS.find(([key]) => key === project.coverStyle)
  return chosen ?? CLOTHS[[...project.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 8]
}

export function BookCover({ project }: { project: ShelfProject }) {
  if (project.coverId) return <img loading="lazy" src={assetUrl(project.coverId)} alt="" />
  return (
    <span className="binding" style={{ '--cloth': cloth(project)[2] } as React.CSSProperties}>
      <span className="stamp" dir="auto">{project.title}</span>
    </span>
  )
}
