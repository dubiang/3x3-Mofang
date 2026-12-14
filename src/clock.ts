// Some mobile clocks suspend performance.now() during device sleep.
// Only compensate a material discrepancy across a hidden interval.
export class SessionClock {
  private offset = 0
  private hidden?: { monotonic:number; wall:number }

  now(monotonic = performance.now()) { return monotonic + this.offset }

  visibility(hidden:boolean, monotonic = performance.now(), wall = Date.now()) {
    if (hidden) {
      this.hidden ??= {monotonic,wall}
    } else if (this.hidden) {
      const missed = wall - this.hidden.wall - (monotonic - this.hidden.monotonic)
      if (missed > 100) this.offset += missed
      this.hidden = undefined
    }
  }
}
