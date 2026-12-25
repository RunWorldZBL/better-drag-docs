// Keep the React component and the web function distinct even on case-insensitive hosts.
export function slug(page: string | undefined, id: string | undefined) {
  return page === 'api' && id === 'Draggable' ? 'react-Draggable' : id
}
export function symbolId(page: string | undefined, path: string | undefined) {
  return page === 'api' && path === 'react-Draggable' ? 'Draggable' : path
}
