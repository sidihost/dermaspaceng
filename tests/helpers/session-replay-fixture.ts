export function replayFixture(at = 1000) {
  return [
    { type: 4, timestamp: at, data: { href: '/services', width: 390, height: 844 } },
    { type: 2, timestamp: at + 1, data: { node: { type: 0, id: 1, childNodes: [
      { type: 2, id: 2, tagName: 'html', attributes: {}, childNodes: [
        { type: 2, id: 3, tagName: 'head', attributes: {}, childNodes: [] },
        { type: 2, id: 4, tagName: 'body', attributes: {}, childNodes: [{ type: 3, id: 5, textContent: 'private-test-text' }] },
      ] },
    ] }, initialOffset: { top: 0, left: 0 } } },
    { type: 5, timestamp: at + 2, data: { tag: 'route', payload: { path: '/services' } } },
    { type: 3, timestamp: at + 60000, data: { source: 2, type: 2, id: 7, x: 40, y: 80 } },
  ]
}
