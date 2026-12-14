export type Axis = 0 | 1 | 2
export type Vec = [number, number, number]
export type Move = { axis: Axis; layer: number; direction: 1 | -1 }
export type Piece = { home: Vec; position: Vec; basis: [Vec, Vec, Vec] }
export const axes = [0, 1, 2] as const
export const inverse = (m: Move): Move => ({ ...m, direction: m.direction === 1 ? -1 : 1 })

// Columns of the local-to-world rotation, always signed unit vectors.
function rotate(v: Vec, { axis, direction }: Move) {
  const i = (axis + 1) % 3, j = (axis + 2) % 3
  const a = v[i]
  v[i] = -direction * v[j] || 0
  v[j] = direction * a || 0
}

export class Cube {
  readonly radius = 1
  readonly pieces: Piece[] = []
  constructor() {
    const r = this.radius
    for (let x = -r; x <= r; x++)
      for (let y = -r; y <= r; y++)
        for (let z = -r; z <= r; z++)
          this.pieces.push({ home:[x,y,z], position:[x,y,z], basis:[[1,0,0],[0,1,0],[0,0,1]] })
  }

  slice({ axis, layer }: Move) {
    return this.pieces.filter(p => p.position[axis] === layer)
  }

  apply(move: Move) {
    for (const piece of this.slice(move)) {
      rotate(piece.position, move)
      piece.basis.forEach(v => rotate(v, move))
    }
  }

  reset() {
    for (const p of this.pieces) {
      p.position = [...p.home]
      p.basis = [[1,0,0],[0,1,0],[0,0,1]]
    }
  }

  isSolved() {
    // Each original sticker color must point in a single world direction.
    const faces = new Map<number, number>()
    for (const p of this.pieces) for (const i of axes) {
      if (Math.abs(p.home[i]) !== this.radius) continue
      const color = (i + 1) * Math.sign(p.home[i])
      const normal = p.basis[i]
      const face = (normal[0] + 2*normal[1] + 3*normal[2]) * Math.sign(color)
      if (faces.has(color) && faces.get(color) !== face) return false
      faces.set(color, face)
    }
    return faces.size === 6
  }

  snapshot() { return structuredClone(this.pieces) }
}
