// The small movements that code has to start. Those that CSS can start alone have their times in tokens.css.
export const MOTIONS = {
  /** A heart that is given. */
  heart: {
    frames: [{ transform: 'scale(.6)' }, { transform: 'scale(1.3)' }, { transform: 'none' }],
    timing: { duration: 320, easing: 'ease-out' },
  },
  /** The words of a new random quote slide in. */
  quote: {
    frames: [
      { transform: 'translateX(14px)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    timing: { duration: 300, easing: 'ease-out' },
  },
  /** The cover beside it settles. */
  cover: {
    frames: [
      { transform: 'rotate(-5deg) scale(.94)', opacity: 0.3 },
      { transform: 'none', opacity: 1 },
    ],
    timing: { duration: 340, easing: 'ease-out' },
  },
  /** The button that draws another one goes half a turn. */
  shuffle: {
    frames: [{ transform: 'none' }, { transform: 'rotate(180deg)' }],
    timing: { duration: 320, easing: 'ease-out' },
  },
  /** What was just saved lands in its place. */
  land: {
    frames: [
      { transform: 'translateY(18px) scale(.94)', opacity: 0.2 },
      { transform: 'none', opacity: 1 },
    ],
    timing: { duration: 560, easing: 'cubic-bezier(.3,1.3,.5,1)' },
  },
} satisfies Record<string, { frames: Keyframe[]; timing: KeyframeAnimationOptions }>

/** Does nothing when she has asked for less motion. */
export function play(element: Element | null | undefined, name: keyof typeof MOTIONS) {
  if (!element?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const { frames, timing } = MOTIONS[name]
  element.animate(frames, timing)
}
