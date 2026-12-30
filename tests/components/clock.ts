/** Lets time pass for what asks how long it has been there, without waiting for it. */
const now = performance.now.bind(performance)
let ahead = 0
performance.now = () => now() + ahead

export function later(ms: number) {
  ahead += ms
}
/** As long as anyone takes to read a question before the answer. */
export const afterReading = () => {
  later(600)
}
