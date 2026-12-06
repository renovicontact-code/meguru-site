(() => {
  'use strict'

  const KEY = 'meguru-video-catalog-layout-v1'
  const DEFAULT_GROUPS = Object.freeze([
    Object.freeze({ id: 'story', name: '物語の導入' }),
    Object.freeze({ id: 'library', name: '学びの動画' }),
  ])

  function normalize(input) {
    const source = input && typeof input === 'object' ? input : {}
    const groups = DEFAULT_GROUPS.map((group) => ({ ...group }))
    const ids = new Set(groups.map((group) => group.id))
    for (const group of Array.isArray(source.groups) ? source.groups : []) {
      const id = typeof group?.id === 'string' ? group.id.trim() : ''
      const name = typeof group?.name === 'string' ? group.name.trim().slice(0, 60) : ''
      if (!/^[A-Za-z0-9_-]+$/.test(id) || !name || ids.has(id)) continue
      ids.add(id)
      groups.push({ id, name })
    }
    const assignments = {}
    for (const [key, groupId] of Object.entries(source.assignments && typeof source.assignments === 'object' ? source.assignments : {})) {
      if (typeof groupId === 'string' && ids.has(groupId)) assignments[key] = groupId
    }
    return {
      version: 1,
      order: [...new Set((Array.isArray(source.order) ? source.order : []).filter((key) => typeof key === 'string' && key.trim()).map((key) => key.trim()))],
      groups,
      assignments,
      updatedAt: typeof source.updatedAt === 'string' ? source.updatedAt : undefined,
    }
  }

  function read() {
    try { return normalize(JSON.parse(localStorage.getItem(KEY) || '{}')) } catch { return normalize({}) }
  }

  function write(input) {
    const next = normalize({ ...input, updatedAt: new Date().toISOString() })
    const raw = JSON.stringify(next)
    localStorage.setItem(KEY, raw)
    if (localStorage.getItem(KEY) !== raw) throw new Error('動画一覧の保存確認に失敗しました')
    return next
  }

  function apply(entries, unlocked) {
    const layout = read()
    const groupIndex = (id) => Math.max(0, layout.groups.findIndex((group) => group.id === id))
    const orderIndex = new Map(layout.order.map((key, index) => [key, index]))
    const result = entries.map((entry, index) => {
      const fallbackGroup = entry.key === 'scene2' || entry.key === 'scene4' ? 'story' : 'library'
      const group = layout.assignments[entry.key] || fallbackGroup
      const groupName = layout.groups.find((item) => item.id === group)?.name || layout.groups[groupIndex(group)]?.name || '学びの動画'
      return { ...entry, group, groupName, __index: index }
    })
    if (unlocked) {
      result.sort((a, b) => groupIndex(a.group) - groupIndex(b.group)
        || (orderIndex.get(a.key) ?? layout.order.length + a.__index) - (orderIndex.get(b.key) ?? layout.order.length + b.__index))
    }
    return result.map(({ __index, ...entry }) => entry)
  }

  window.MeguruVideoLayout = Object.freeze({ KEY, read, write, apply, normalize })
})()
